import {
  MajikKey,
  type MajikKeyDangerousJSON,
  type MnemonicLanguage,
} from "@majikah/majik-key";
import {
  parseAuthorityId,
  parseAuthorityKeyId,
  parseMajikKeyFingerprint,
  parseSignerId,
} from "@majikah/majik-ticket";
import type {
  TicketAuthorityIdentity,
  TicketSignerIdentity,
} from "@majikah/majik-ticket";
import type { EventAuthorityIdentity } from "../domain/authority/event-authority-identity.js";
import type { MajikEventKeySource } from "../domain/authority/majik-event-key-source.js";
import { isJsonValue } from "../../utils/json.js";
import { getOwnDataProperty, isPlainObject } from "../../utils/objects.js";
import { parseIsoTimestamp } from "../../utils/timestamps.js";

const MAX_LABEL_LENGTH = 128;
const MAX_MNEMONIC_LENGTH = 4096;
const MIN_VAULT_PASSPHRASE_LENGTH = 16;
const MAX_VAULT_PASSPHRASE_LENGTH = 4096;
const MAX_DANGEROUS_JSON_LENGTH = 16 * 1024 * 1024;
const SUPPORTED_MNEMONIC_LANGUAGES = new Set<MnemonicLanguage>([
  "en", "fr", "es", "it", "ja", "ko", "czech", "pt", "zh-cn", "zh-tw",
]);

export function parseMajikEventKeySource(value: unknown): MajikEventKeySource {
  const source = requirePlainDataObject(value, "MajikEvent key source");
  const kind = readString(source, "kind");

  switch (kind) {
    case "generate": {
      assertAllowedKeys(source, [
        "kind",
        "vaultPassphrase",
        "label",
        "mnemonicLanguage",
      ]);
      const vaultPassphrase = requireVaultPassphrase(source);
      const label = readOptionalLabel(source);
      const mnemonicLanguage = readOptionalLanguage(source);
      return {
        kind: "generate",
        vaultPassphrase,
        ...(label === undefined ? {} : { label }),
        ...(mnemonicLanguage === undefined ? {} : { mnemonicLanguage }),
      };
    }
    case "mnemonic": {
      assertAllowedKeys(source, [
        "kind",
        "mnemonic",
        "vaultPassphrase",
        "label",
        "mnemonicLanguage",
      ]);
      const mnemonic = requireNonEmptyString(source, "mnemonic");
      if (mnemonic.length > MAX_MNEMONIC_LENGTH) {
        throw new TypeError("Mnemonic exceeds the 4096-character input limit.");
      }
      if (!MajikKey.validateMnemonic(mnemonic)) {
        throw new TypeError(
          "MajikEvent mnemonic must have a supported BIP-39 word count.",
        );
      }
      const vaultPassphrase = requireVaultPassphrase(source);
      const label = readOptionalLabel(source);
      const mnemonicLanguage = readOptionalLanguage(source);
      return {
        kind: "mnemonic",
        mnemonic,
        vaultPassphrase,
        ...(label === undefined ? {} : { label }),
        ...(mnemonicLanguage === undefined ? {} : { mnemonicLanguage }),
      };
    }
    case "instance": {
      assertAllowedKeys(source, ["kind", "key"]);
      const key = readRequiredData(source, "key");
      if (!(key instanceof MajikKey)) {
        throw new TypeError(
          "MajikEvent instance key source must be an actual MajikKey.",
        );
      }
      if (!key.isUnlocked) {
        throw new TypeError("MajikEvent instance key source must be unlocked.");
      }
      if (!key.isCoreComplete) {
        throw new TypeError(
          "MajikEvent instance key source must contain all core keys.",
        );
      }
      parseMajikKeyFingerprint(key.fingerprint);
      return { kind: "instance", key };
    }
    case "dangerous-json": {
      assertAllowedKeys(source, ["kind", "json"]);
      const json = readRequiredData(source, "json");
      if (typeof json === "string") {
        if (
          json.trim().length === 0 ||
          json.length > MAX_DANGEROUS_JSON_LENGTH
        ) {
          throw new TypeError(
            "Dangerous MajikKey JSON string is empty or exceeds 16 MiB.",
          );
        }
      } else if (
        !isJsonValue(json, {
          maxDepth: 64,
          maxNodes: 100_000,
          maxStringLength: 8 * 1024 * 1024,
          maxTotalStringLength: MAX_DANGEROUS_JSON_LENGTH,
        }) ||
        json === null ||
        typeof json !== "object" ||
        Array.isArray(json)
      ) {
        throw new TypeError(
          "Dangerous MajikKey JSON must be a bounded, plain JSON-safe object (maximum depth 64, 100000 values, 8 MiB per string, and 16 MiB total string content).",
        );
      }
      return {
        kind: "dangerous-json",
        json: json as MajikKeyDangerousJSON | string,
      };
    }
    default:
      throw new TypeError("Unsupported MajikEvent key source kind.");
  }
}

export function parseEventAuthorityIdentity(
  value: unknown,
  key: MajikKey,
): EventAuthorityIdentity {
  const source = requirePlainDataObject(value, "EventAuthority identity");
  assertAllowedKeys(source, [
    "authorityId",
    "signerId",
    "authorityKeyId",
    "keyFingerprint",
    "signer",
    "publicIdentity",
  ]);

  const authorityId = parseAuthorityId(readRequiredData(source, "authorityId"));
  const signerId = parseSignerId(readRequiredData(source, "signerId"));
  const authorityKeyId = parseAuthorityKeyId(
    readRequiredData(source, "authorityKeyId"),
  );
  const keyFingerprint = parseMajikKeyFingerprint(
    readRequiredData(source, "keyFingerprint"),
  );

  if (keyFingerprint !== key.fingerprint) {
    throw new TypeError(
      "EventAuthority identity fingerprint does not match its MajikKey.",
    );
  }

  const signer = parseAuthoritySigner(readRequiredData(source, "signer"));
  const publicIdentity = parseAuthorityPublicIdentity(
    readRequiredData(source, "publicIdentity"),
  );

  if (!equalBytes(publicIdentity.publicKey, key.publicKey.raw)) {
    throw new TypeError(
      "EventAuthority public X25519 key does not match its MajikKey.",
    );
  }

  if (
    signer.signerId !== signerId ||
    signer.keyId !== authorityKeyId ||
    signer.publicKeyFingerprint !== keyFingerprint ||
    signer.role !== "authority"
  ) {
    throw new TypeError(
      "EventAuthority signer identity does not match its authority key.",
    );
  }

  if (
    publicIdentity.authorityId !== authorityId ||
    publicIdentity.keyId !== authorityKeyId ||
    publicIdentity.publicKeyFingerprint !== keyFingerprint
  ) {
    throw new TypeError(
      "EventAuthority public identity does not match its authority key.",
    );
  }

  if (signer.principalId !== undefined && signer.principalId !== authorityId) {
    throw new TypeError(
      "Authority signer principalId must match the event authorityId.",
    );
  }

  return Object.freeze({
    authorityId,
    signerId,
    authorityKeyId,
    keyFingerprint,
    signer,
    publicIdentity,
  });
}

function equalBytes(left: Uint8Array, right: Uint8Array): boolean {
  if (left.byteLength !== right.byteLength) return false;
  let difference = 0;
  for (let index = 0; index < left.byteLength; index += 1) {
    difference |= left[index]! ^ right[index]!;
  }
  return difference === 0;
}

function parseAuthoritySigner(value: unknown): TicketSignerIdentity {
  const signer = requirePlainDataObject(value, "Authority signer identity");
  const signerId = parseSignerId(readRequiredData(signer, "signerId"));
  const role = readString(signer, "role");
  if (role !== "authority") {
    throw new TypeError(
      "EventAuthority requires a signer with role authority.",
    );
  }

  const keyId = parseAuthorityKeyId(readRequiredData(signer, "keyId"));
  const publicKeyFingerprint = parseMajikKeyFingerprint(
    readRequiredData(signer, "publicKeyFingerprint"),
  );
  const algorithmCapabilities = readStringArray(
    signer,
    "algorithmCapabilities",
  ).map(
    (capability) =>
      capability as TicketSignerIdentity["algorithmCapabilities"][number],
  );
  const verificationKeys = readVerificationKeys(signer);
  const principalValue = optionalData(signer, "principalId");
  const principalId =
    principalValue === undefined ? undefined : parseAuthorityId(principalValue);
  const notBefore = readOptionalTimestamp(signer, "notBefore");
  const expiresAt = readOptionalTimestamp(signer, "expiresAt");
  const scopes = readOptionalStringArray(signer, "scopes");

  return Object.freeze({
    signerId,
    role: "authority",
    keyId,
    publicKeyFingerprint,
    algorithmCapabilities: Object.freeze(algorithmCapabilities),
    verificationKeys: Object.freeze(verificationKeys),
    ...(principalId === undefined ? {} : { principalId }),
    ...(notBefore === undefined ? {} : { notBefore }),
    ...(expiresAt === undefined ? {} : { expiresAt }),
    ...(scopes === undefined ? {} : { scopes: Object.freeze(scopes) }),
  });
}

function parseAuthorityPublicIdentity(value: unknown): TicketAuthorityIdentity {
  const identity = requirePlainDataObject(
    value,
    "Ticket authority public identity",
  );
  const authorityId = parseAuthorityId(
    readRequiredData(identity, "authorityId"),
  );
  const keyId = parseAuthorityKeyId(readRequiredData(identity, "keyId"));
  const publicKeyFingerprint = parseMajikKeyFingerprint(
    readRequiredData(identity, "publicKeyFingerprint"),
  );
  const publicKey = readRequiredData(identity, "publicKey");
  if (!(publicKey instanceof Uint8Array) || publicKey.byteLength !== 32) {
    throw new TypeError(
      "Ticket authority public identity requires a 32-byte X25519 public key.",
    );
  }
  const algorithmCapabilities = readStringArray(
    identity,
    "algorithmCapabilities",
  ).map(
    (capability) =>
      capability as TicketAuthorityIdentity["algorithmCapabilities"][number],
  );

  return Object.freeze({
    authorityId,
    keyId,
    publicKeyFingerprint,
    publicKey: publicKey.slice(),
    algorithmCapabilities: Object.freeze(algorithmCapabilities),
  });
}

function readVerificationKeys(
  signer: Record<string, unknown>,
): TicketSignerIdentity["verificationKeys"] {
  const value = readRequiredData(signer, "verificationKeys");
  if (!Array.isArray(value)) {
    throw new TypeError("Authority signer verificationKeys must be an array.");
  }

  return value.map((entry) => {
    const key = requirePlainDataObject(entry, "Signer verification key");
    assertAllowedKeys(key, ["id", "publicKey"]);
    return Object.freeze({
      id: readString(
        key,
        "id",
      ) as TicketSignerIdentity["verificationKeys"][number]["id"],
      publicKey: requireNonEmptyString(key, "publicKey"),
    });
  });
}

function readStringArray(
  source: Record<string, unknown>,
  key: string,
): string[] {
  const value = readRequiredData(source, key);
  if (
    !Array.isArray(value) ||
    !value.every((entry) => typeof entry === "string" && entry.length > 0)
  ) {
    throw new TypeError(key + " must be an array of non-empty strings.");
  }
  return [...value];
}

function readOptionalStringArray(
  source: Record<string, unknown>,
  key: string,
): string[] | undefined {
  const value = optionalData(source, key);
  if (value === undefined) {
    return undefined;
  }
  if (
    !Array.isArray(value) ||
    !value.every((entry) => typeof entry === "string" && entry.length > 0)
  ) {
    throw new TypeError(key + " must be an array of non-empty strings.");
  }
  return [...value];
}

function readOptionalTimestamp(
  source: Record<string, unknown>,
  key: string,
): string | undefined {
  const value = optionalData(source, key);
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== "string" || parseIsoTimestamp(value) === null) {
    throw new TypeError(key + " must be an ISO 8601 timestamp.");
  }
  return value;
}

function readOptionalLabel(
  source: Record<string, unknown>,
): string | undefined {
  const value = optionalData(source, "label");
  if (value === undefined) return undefined;
  if (
    typeof value !== "string" ||
    value.trim().length === 0 ||
    value.length > MAX_LABEL_LENGTH
  ) {
    throw new TypeError(
      "MajikEvent key label must be a non-empty string of at most 128 characters.",
    );
  }
  return value;
}

function readOptionalLanguage(
  source: Record<string, unknown>,
): MnemonicLanguage | undefined {
  const value = optionalData(source, "mnemonicLanguage");
  if (value === undefined) return undefined;
  if (
    typeof value !== "string" ||
    !SUPPORTED_MNEMONIC_LANGUAGES.has(value as MnemonicLanguage)
  ) {
    throw new TypeError(
      "Mnemonic language must be one of the supported BIP-39 languages.",
    );
  }
  return value as MnemonicLanguage;
}

function requireVaultPassphrase(source: Record<string, unknown>): string {
  const value = requireNonEmptyString(source, "vaultPassphrase");
  if (
    value.length < MIN_VAULT_PASSPHRASE_LENGTH ||
    value.length > MAX_VAULT_PASSPHRASE_LENGTH
  ) {
    throw new TypeError(
      "vaultPassphrase must contain between 16 and 4096 characters.",
    );
  }
  return value;
}

function requireNonEmptyString(
  source: Record<string, unknown>,
  key: string,
): string {
  const value = readRequiredData(source, key);
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new TypeError(key + " must be a non-empty string.");
  }
  return value;
}

function readString(source: Record<string, unknown>, key: string): string {
  const value = readRequiredData(source, key);
  if (typeof value !== "string") {
    throw new TypeError(key + " must be a string.");
  }
  return value;
}

function readRequiredData(
  source: Record<string, unknown>,
  key: string,
): unknown {
  const property = getOwnDataProperty(source, key);
  if (property.kind !== "data" || !property.enumerable) {
    throw new TypeError(key + " must be an own enumerable data property.");
  }
  return property.value;
}

function optionalData(source: Record<string, unknown>, key: string): unknown {
  const property = getOwnDataProperty(source, key);
  if (property.kind === "missing") return undefined;
  if (property.kind !== "data" || !property.enumerable) {
    throw new TypeError(key + " must be an own enumerable data property.");
  }
  return property.value;
}

function requirePlainDataObject(
  value: unknown,
  label: string,
): Record<string, unknown> {
  if (!isPlainObject(value)) {
    throw new TypeError(label + " must be a plain object.");
  }
  for (const key of Reflect.ownKeys(value)) {
    if (typeof key !== "string") {
      throw new TypeError(label + " cannot contain symbol properties.");
    }
    const property = getOwnDataProperty(value, key);
    if (property.kind !== "data" || !property.enumerable) {
      throw new TypeError(
        label + " properties must be own enumerable data properties.",
      );
    }
  }
  return value;
}

function assertAllowedKeys(
  source: Record<string, unknown>,
  allowed: readonly string[],
): void {
  for (const key of Reflect.ownKeys(source)) {
    if (typeof key !== "string" || !allowed.includes(key)) {
      throw new TypeError("Object contains an unsupported field.");
    }
  }
}
