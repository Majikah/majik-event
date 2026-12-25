import { Buffer } from "node:buffer";
import { createHash, randomUUID } from "node:crypto";
import {
  lstat,
  mkdir,
  open,
  readFile,
  readdir,
  rename,
  rm,
} from "node:fs/promises";
import { isAbsolute, resolve, join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { parseEventId } from "@majikah/majik-ticket";
import { MajikEvent } from "../../core/domain/event/majik-event.js";
import {
  EventRepositoryConflictError,
  type EventRepository,
  type EventRepositoryRecord,
} from "../../core/ports/event-repository.js";

const MANIFEST_SCHEMA = "MAJIKEVENT-NODE-REPOSITORY";
const MANIFEST_VERSION = 1;
const MAX_EVENT_BYTES = 32 * 1024 * 1024;
const MAX_MANIFEST_BYTES = 16 * 1024 * 1024;
const MAX_RECORDS = 100_000;
const EVENT_FILENAME_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.mjkevt$/;
const FINGERPRINT_PATTERN = /^[A-Za-z0-9+/_=:.-]{16,512}$/;

interface StoredEventEntry {
  readonly eventId: string;
  readonly authorityKeyFingerprint: string;
  readonly filename: string;
  readonly digest: string;
  readonly byteLength: number;
}

interface RepositoryManifest {
  readonly schema: typeof MANIFEST_SCHEMA;
  readonly version: typeof MANIFEST_VERSION;
  readonly events: readonly StoredEventEntry[];
}

/** Configuration for the same-host filesystem event repository. */
export interface NodeFileEventRepositoryOptions {
  /** Directory owned exclusively by this repository instance and its host application. */
  readonly directory: string;
  /** Maximum time to wait for another process to release the repository lock. */
  readonly lockTimeoutMs?: number;
  /** Delay between lock acquisition attempts. */
  readonly lockRetryIntervalMs?: number;
}

/** Raised when another process holds the repository lock for too long. */
/** Raised when another process holds the repository lock beyond the configured wait. */
export class EventRepositoryBusyError extends Error {
  readonly code = "ERR_EVENT_REPOSITORY_BUSY" as const;

  /** Create an error describing a same-host repository lock timeout. */
  constructor(timeoutMs: number) {
    super(
      "MajikEvent repository lock was not acquired within " +
        timeoutMs +
        " ms.",
    );
    this.name = "EventRepositoryBusyError";
  }
}

/**
 * Node.js filesystem adapter for the portable EventRepository port.
 *
 * Writes are serialized across processes with an exclusive lock file. Event
 * payloads are immutable files; one atomically replaced manifest is the commit
 * point for create, update, key rotation and delete operations. Reads take the
 * same lock so an old payload cannot be removed during an in-flight read.
 *
 * The lock is fail-closed: after an unclean process termination, an operator
 * must confirm that no writer remains and remove the stale repository.lock.
 * The adapter never guesses whether a lock is stale based on PID reuse or
 * machine-local time.
 */
/**
 * Same-host Node.js filesystem implementation of the portable EventRepository contract.
 * It uses a lock file and atomic manifest replacement; it is not distributed storage.
 */
export class NodeFileEventRepository implements EventRepository {
  readonly #directory: string;
  readonly #eventsDirectory: string;
  readonly #manifestPath: string;
  readonly #lockPath: string;
  readonly #lockTimeoutMs: number;
  readonly #lockRetryIntervalMs: number;

  private constructor(
    directory: string,
    options: Required<
      Pick<
        NodeFileEventRepositoryOptions,
        "lockTimeoutMs" | "lockRetryIntervalMs"
      >
    >,
  ) {
    this.#directory = directory;
    this.#eventsDirectory = join(directory, "events");
    this.#manifestPath = join(directory, "manifest.json");
    this.#lockPath = join(directory, "repository.lock");
    this.#lockTimeoutMs = options.lockTimeoutMs;
    this.#lockRetryIntervalMs = options.lockRetryIntervalMs;
    Object.freeze(this);
  }

  /** Create or open a repository directory without following a symlink at the directory itself. */
  /** Open a repository directory, creating its initial manifest when needed. */
  static async open(
    options: NodeFileEventRepositoryOptions,
  ): Promise<NodeFileEventRepository> {
    if (
      !options ||
      typeof options.directory !== "string" ||
      options.directory.trim().length === 0
    ) {
      throw new TypeError(
        "Node file repository directory must be a non-empty path.",
      );
    }
    const directory = resolve(options.directory);
    if (!isAbsolute(directory))
      throw new TypeError(
        "Node file repository directory must resolve to an absolute path.",
      );
    const lockTimeoutMs = options.lockTimeoutMs ?? 5_000;
    const lockRetryIntervalMs = options.lockRetryIntervalMs ?? 25;
    if (
      !Number.isSafeInteger(lockTimeoutMs) ||
      lockTimeoutMs < 0 ||
      lockTimeoutMs > 300_000
    ) {
      throw new RangeError(
        "lockTimeoutMs must be an integer from 0 to 300000.",
      );
    }
    if (
      !Number.isSafeInteger(lockRetryIntervalMs) ||
      lockRetryIntervalMs < 1 ||
      lockRetryIntervalMs > 5_000
    ) {
      throw new RangeError(
        "lockRetryIntervalMs must be an integer from 1 to 5000.",
      );
    }

    await mkdir(directory, { recursive: true, mode: 0o700 });
    const directoryStat = await lstat(directory);
    if (!directoryStat.isDirectory() || directoryStat.isSymbolicLink()) {
      throw new TypeError(
        "Node file repository path must be a real directory, not a symbolic link.",
      );
    }
    const repository = new NodeFileEventRepository(directory, {
      lockTimeoutMs,
      lockRetryIntervalMs,
    });
    await mkdir(repository.#eventsDirectory, { recursive: true, mode: 0o700 });
    const eventsStat = await lstat(repository.#eventsDirectory);
    if (!eventsStat.isDirectory() || eventsStat.isSymbolicLink()) {
      throw new TypeError(
        "Node file repository events path must be a real directory, not a symbolic link.",
      );
    }
    return repository;
  }

  /** Load one event by EventId and return a detached serialized record. */
  async get(
    eventId: EventRepositoryRecord["eventId"],
  ): Promise<EventRepositoryRecord | undefined> {
    const parsedId = parseEventId(eventId);
    return this.#withLock(async () => {
      const manifest = await this.#readManifest();
      const entry = manifest.events.find((item) => item.eventId === parsedId);
      return entry === undefined ? undefined : this.#readRecord(entry);
    });
  }

  /** Find the event currently bound to an active authority-key fingerprint. */
  async getByAuthorityKeyFingerprint(
    fingerprint: EventRepositoryRecord["authorityKeyFingerprint"],
  ): Promise<EventRepositoryRecord | undefined> {
    const parsedFingerprint = validateFingerprint(fingerprint);
    return this.#withLock(async () => {
      const manifest = await this.#readManifest();
      const entry = manifest.events.find(
        (item) => item.authorityKeyFingerprint === parsedFingerprint,
      );
      return entry === undefined ? undefined : this.#readRecord(entry);
    });
  }

  /** Atomically save an event while enforcing EventId and fingerprint uniqueness. */
  async save(record: EventRepositoryRecord): Promise<void> {
    const input = parseEventRepositoryRecord(record);
    const eventId = parseEventId(input.eventId);
    const authorityKeyFingerprint = validateFingerprint(
      input.authorityKeyFingerprint,
    );

    // Validate the complete document before it can influence the repository indexes.
    const serializedEvent = input.serializedEvent;
    const restored = await MajikEvent.restore(serializedEvent);
    try {
      if (restored.eventId !== eventId) {
        throw new TypeError(
          "EventRepositoryRecord eventId does not match the serialized MajikEvent.",
        );
      }
      if (
        restored.authority.identity.keyFingerprint !== authorityKeyFingerprint
      ) {
        throw new TypeError(
          "EventRepositoryRecord authorityKeyFingerprint does not match the serialized MajikEvent.",
        );
      }
    } finally {
      restored.authority.lock();
    }

    const digest = createHash("sha256")
      .update(serializedEvent)
      .digest("base64url");
    await this.#withLock(async () => {
      const manifest = await this.#readManifest();
      const existing = manifest.events.find(
        (entry) => entry.eventId === eventId,
      );
      const fingerprintOwner = manifest.events.find(
        (entry) =>
          entry.authorityKeyFingerprint === authorityKeyFingerprint &&
          entry.eventId !== eventId,
      );
      if (fingerprintOwner !== undefined) {
        throw new EventRepositoryConflictError(
          "The authority key fingerprint is already assigned to another event.",
        );
      }

      const filename = randomUUID() + ".mjkevt";
      const payloadPath = join(this.#eventsDirectory, filename);
      await this.#writeNewFile(payloadPath, serializedEvent);

      const nextEvents = manifest.events
        .filter((entry) => entry.eventId !== eventId)
        .concat(
          Object.freeze({
            eventId,
            authorityKeyFingerprint,
            filename,
            digest,
            byteLength: serializedEvent.byteLength,
          }),
        )
        .sort((left, right) => left.eventId.localeCompare(right.eventId));

      try {
        await this.#writeManifest(
          Object.freeze({
            schema: MANIFEST_SCHEMA,
            version: MANIFEST_VERSION,
            events: Object.freeze(nextEvents),
          }),
        );
      } catch (error) {
        await rm(payloadPath, { force: true }).catch(() => undefined);
        throw error;
      }

      if (existing !== undefined && existing.filename !== filename) {
        await rm(join(this.#eventsDirectory, existing.filename), {
          force: true,
        }).catch(() => undefined);
      }
    });
  }

  /** Remove an event record and release its active authority-key fingerprint. */
  async delete(eventId: EventRepositoryRecord["eventId"]): Promise<void> {
    const parsedId = parseEventId(eventId);
    await this.#withLock(async () => {
      const manifest = await this.#readManifest();
      const existing = manifest.events.find(
        (entry) => entry.eventId === parsedId,
      );
      if (existing === undefined) return;
      const nextEvents = manifest.events.filter(
        (entry) => entry.eventId !== parsedId,
      );
      await this.#writeManifest(
        Object.freeze({
          schema: MANIFEST_SCHEMA,
          version: MANIFEST_VERSION,
          events: Object.freeze(nextEvents),
        }),
      );
      await rm(join(this.#eventsDirectory, existing.filename), {
        force: true,
      }).catch(() => undefined);
    });
  }

  async #withLock<T>(operation: () => Promise<T>): Promise<T> {
    const rootStat = await lstat(this.#directory);
    const eventsStat = await lstat(this.#eventsDirectory);
    if (
      !rootStat.isDirectory() ||
      rootStat.isSymbolicLink() ||
      !eventsStat.isDirectory() ||
      eventsStat.isSymbolicLink()
    ) {
      throw new TypeError(
        "Node file repository directories must remain real, non-symbolic directories.",
      );
    }
    const handle = await this.#acquireLock();
    try {
      return await operation();
    } finally {
      await handle.close().catch(() => undefined);
      await rm(this.#lockPath, { force: true }).catch(() => undefined);
    }
  }

  async #acquireLock(): Promise<Awaited<ReturnType<typeof open>>> {
    const deadline = Date.now() + this.#lockTimeoutMs;
    for (;;) {
      let handle: Awaited<ReturnType<typeof open>>;
      try {
        handle = await open(this.#lockPath, "wx", 0o600);
      } catch (error) {
        if (!isAlreadyExistsError(error)) throw error;
        if (Date.now() >= deadline)
          throw new EventRepositoryBusyError(this.#lockTimeoutMs);
        await delay(this.#lockRetryIntervalMs);
        continue;
      }

      try {
        await handle.writeFile(
          JSON.stringify({
            pid: process.pid,
            acquiredAt: new Date().toISOString(),
          }),
        );
        await handle.sync();
        return handle;
      } catch (error) {
        await handle.close().catch(() => undefined);
        await rm(this.#lockPath, { force: true }).catch(() => undefined);
        throw error;
      }
    }
  }

  async #readManifest(): Promise<RepositoryManifest> {
    try {
      const stat = await lstat(this.#manifestPath);
      if (!stat.isFile() || stat.isSymbolicLink()) {
        throw new TypeError(
          "Node file repository manifest must be a regular file.",
        );
      }
    } catch (error) {
      if (!isNotFoundError(error)) throw error;
    }
    let source: string;
    try {
      const bytes = await readFile(this.#manifestPath);
      if (bytes.byteLength > MAX_MANIFEST_BYTES) {
        throw new TypeError("Node file repository manifest exceeds 16 MiB.");
      }
      source = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch (error) {
      if (isNotFoundError(error)) {
        // Preserve orphan payloads when the manifest is missing; deleting
        // them would turn a damaged index into silent data loss. Incomplete
        // manifest temp files are safe to remove because they are never commit points.
        const rootFiles = await readdir(this.#directory);
        for (const filename of rootFiles) {
          if (
            filename.startsWith("manifest.json.") &&
            filename.endsWith(".tmp")
          ) {
            await rm(join(this.#directory, filename), { force: true }).catch(
              () => undefined,
            );
          }
        }
        return Object.freeze({
          schema: MANIFEST_SCHEMA,
          version: MANIFEST_VERSION,
          events: Object.freeze([]),
        });
      }
      throw error;
    }

    let value: unknown;
    try {
      value = JSON.parse(source) as unknown;
    } catch {
      throw new TypeError("Node file repository manifest is malformed JSON.");
    }
    const manifest = validateManifest(value);
    if (JSON.stringify(manifest) !== source) {
      throw new TypeError(
        "Node file repository manifest must use its canonical, duplicate-free JSON representation.",
      );
    }
    await this.#cleanupOrphans(manifest);
    return manifest;
  }

  async #cleanupOrphans(manifest: RepositoryManifest): Promise<void> {
    const referenced = new Set(manifest.events.map((entry) => entry.filename));
    const eventFiles = await readdir(this.#eventsDirectory);
    for (const filename of eventFiles) {
      if (EVENT_FILENAME_PATTERN.test(filename) && !referenced.has(filename)) {
        await rm(join(this.#eventsDirectory, filename), { force: true }).catch(
          () => undefined,
        );
      }
    }
    const rootFiles = await readdir(this.#directory);
    for (const filename of rootFiles) {
      if (filename.startsWith("manifest.json.") && filename.endsWith(".tmp")) {
        await rm(join(this.#directory, filename), { force: true }).catch(
          () => undefined,
        );
      }
    }
  }

  async #writeManifest(manifest: RepositoryManifest): Promise<void> {
    const serialized = new TextEncoder().encode(JSON.stringify(manifest));
    if (serialized.byteLength > MAX_MANIFEST_BYTES) {
      throw new RangeError(
        "Node file repository manifest would exceed 16 MiB.",
      );
    }
    const temporaryPath = this.#manifestPath + "." + randomUUID() + ".tmp";
    try {
      await this.#writeNewFile(temporaryPath, serialized);
      await rename(temporaryPath, this.#manifestPath);
    } catch (error) {
      await rm(temporaryPath, { force: true }).catch(() => undefined);
      throw error;
    }
  }

  async #writeNewFile(path: string, bytes: Uint8Array): Promise<void> {
    const handle = await open(path, "wx", 0o600);
    try {
      await handle.writeFile(bytes);
      await handle.sync();
    } finally {
      await handle.close();
    }
  }

  async #readRecord(entry: StoredEventEntry): Promise<EventRepositoryRecord> {
    const path = join(this.#eventsDirectory, entry.filename);
    const stat = await lstat(path);
    if (!stat.isFile() || stat.isSymbolicLink()) {
      throw new TypeError("Stored MajikEvent payload must be a regular file.");
    }
    const bytes = await readFile(path);
    if (
      bytes.byteLength !== entry.byteLength ||
      createHash("sha256").update(bytes).digest("base64url") !== entry.digest
    ) {
      throw new TypeError(
        "Stored MajikEvent payload failed its byte-length or SHA-256 integrity check.",
      );
    }
    return Object.freeze({
      eventId: parseEventId(entry.eventId),
      authorityKeyFingerprint:
        entry.authorityKeyFingerprint as EventRepositoryRecord["authorityKeyFingerprint"],
      serializedEvent: Uint8Array.from(bytes),
    });
  }
}

Object.freeze(NodeFileEventRepository.prototype);
Object.freeze(NodeFileEventRepository);

function parseEventRepositoryRecord(value: unknown): {
  readonly eventId: string;
  readonly authorityKeyFingerprint: string;
  readonly serializedEvent: Uint8Array;
} {
  try {
    if (
      value === null ||
      typeof value !== "object" ||
      Array.isArray(value)
    ) {
      throw new TypeError();
    }
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) {
      throw new TypeError();
    }
    const descriptors = Object.getOwnPropertyDescriptors(value);
    const keys = Reflect.ownKeys(descriptors);
    const expected = new Set([
      "eventId",
      "authorityKeyFingerprint",
      "serializedEvent",
    ]);
    if (
      keys.length !== expected.size ||
      keys.some((key) => typeof key !== "string" || !expected.has(key))
    ) {
      throw new TypeError();
    }
    const read = (key: string): unknown => {
      const descriptor = descriptors[key];
      if (
        descriptor === undefined ||
        !("value" in descriptor) ||
        descriptor.enumerable !== true
      ) {
        throw new TypeError();
      }
      return descriptor.value;
    };
    const eventId = read("eventId");
    const authorityKeyFingerprint = read("authorityKeyFingerprint");
    const bytes = read("serializedEvent");
    if (
      typeof eventId !== "string" ||
      typeof authorityKeyFingerprint !== "string" ||
      !(bytes instanceof Uint8Array) ||
      (Object.getPrototypeOf(bytes) !== Uint8Array.prototype &&
        !Buffer.isBuffer(bytes)) ||
      bytes.byteLength < 1 ||
      bytes.byteLength > MAX_EVENT_BYTES
    ) {
      throw new TypeError();
    }
    const serializedEvent = new Uint8Array(bytes.byteLength);
    Uint8Array.prototype.set.call(serializedEvent, bytes);
    return { eventId, authorityKeyFingerprint, serializedEvent };
  } catch {
    throw new TypeError(
      "Event repository save input must be a plain data record with a bounded 1-byte-to-32-MiB event payload.",
    );
  }
}

function validateFingerprint(value: unknown): string {
  if (typeof value !== "string" || !FINGERPRINT_PATTERN.test(value)) {
    throw new TypeError(
      "Authority key fingerprint must be a bounded encoded fingerprint string.",
    );
  }
  return value;
}

function validateManifest(value: unknown): RepositoryManifest {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new TypeError("Node file repository manifest must be an object.");
  }
  const source = value as Record<string, unknown>;
  const keys = Object.keys(source).sort();
  if (
    keys.join("|") !== ["events", "schema", "version"].join("|") ||
    source.schema !== MANIFEST_SCHEMA ||
    source.version !== MANIFEST_VERSION ||
    !Array.isArray(source.events) ||
    source.events.length > MAX_RECORDS
  ) {
    throw new TypeError(
      "Node file repository manifest has an unsupported schema or malformed fields.",
    );
  }
  const ids = new Set<string>();
  const fingerprints = new Set<string>();
  const entries: StoredEventEntry[] = [];
  for (const valueEntry of source.events) {
    if (
      valueEntry === null ||
      typeof valueEntry !== "object" ||
      Array.isArray(valueEntry)
    ) {
      throw new TypeError(
        "Node file repository manifest contains a malformed event entry.",
      );
    }
    const entry = valueEntry as Record<string, unknown>;
    if (
      Object.keys(entry).sort().join("|") !==
        [
          "authorityKeyFingerprint",
          "byteLength",
          "digest",
          "eventId",
          "filename",
        ].join("|") ||
      typeof entry.eventId !== "string" ||
      typeof entry.authorityKeyFingerprint !== "string" ||
      !EVENT_FILENAME_PATTERN.test(String(entry.filename)) ||
      typeof entry.digest !== "string" ||
      !/^[A-Za-z0-9_-]{43}$/.test(entry.digest) ||
      typeof entry.byteLength !== "number" ||
      !Number.isSafeInteger(entry.byteLength) ||
      entry.byteLength < 1 ||
      entry.byteLength > MAX_EVENT_BYTES
    ) {
      throw new TypeError(
        "Node file repository manifest event entry is invalid.",
      );
    }
    const eventId = parseEventId(entry.eventId);
    const fingerprint = validateFingerprint(entry.authorityKeyFingerprint);
    if (ids.has(eventId) || fingerprints.has(fingerprint)) {
      throw new TypeError(
        "Node file repository manifest contains duplicate event or authority-key identities.",
      );
    }
    ids.add(eventId);
    fingerprints.add(fingerprint);
    entries.push(
      Object.freeze({
        eventId,
        authorityKeyFingerprint: fingerprint,
        filename: entry.filename as string,
        digest: entry.digest,
        byteLength: entry.byteLength,
      }),
    );
  }
  entries.sort((left, right) => left.eventId.localeCompare(right.eventId));
  return Object.freeze({
    schema: MANIFEST_SCHEMA,
    version: MANIFEST_VERSION,
    events: Object.freeze(entries),
  });
}

function isAlreadyExistsError(error: unknown): boolean {
  return (
    error !== null &&
    typeof error === "object" &&
    "code" in error &&
    error.code === "EEXIST"
  );
}

function isNotFoundError(error: unknown): boolean {
  return (
    error !== null &&
    typeof error === "object" &&
    "code" in error &&
    error.code === "ENOENT"
  );
}
