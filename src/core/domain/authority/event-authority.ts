import { MajikKey } from "@majikah/majik-key";
import type { MajikKeyJSON } from "@majikah/majik-key";
import {
  MajikKeySigningProvider,
  UUIDv4Generator,
  TICKET_ISSUANCE_SCOPE,
  parseAuthorityKeyId,
  parseIssuerId,
  parseSignerId,
  isTicketDigest,
  parseTicketDigest,
  digestSignedAuthorityManifest,
  digestSignedAuthorityContextUpdate,
  type AuthorityTrustAnchor,
  type AuthorityContextReference,
  type AuthorityIssuerDelegation,
  type AuthorityManifestCheckpoint,
  type AuthorityTrustBundle,
  type AuthoritySignerRosterSnapshot,
  type MajikKeySignerBinding,
  type TicketTrustReference,
  type TicketJsonValue,
} from "@majikah/majik-ticket";
import type { EventAuthorityIdentity } from "./event-authority-identity.js";
import type { EventAuthoritySnapshot } from "./event-authority-snapshot.js";
import type { EventAuthorityState } from "./event-authority-state.js";
import type {
  EventAuthorityBootstrapInput,
  EventAuthorityBootstrapResult,
  EventAuthorityContextPublishResult,
  EventAuthorityContextState,
} from "./event-authority-bootstrap.js";
import type {
  EventIssuerDelegationInput,
  EventIssuerDelegationResult,
  EventIssuerRevocationInput,
  EventIssuerRevocationResult,
} from "./event-issuer-delegation.js";
import type {
  EventAuthorityKeyRotationInput,
  EventAuthorityKeyRotationResult,
} from "./event-authority-key-rotation.js";
import {
  parseEventAuthorityIdentity,
  parseMajikEventKeySource,
} from "../../validation/event-authority.js";
import {
  appendAuthorityContextUpdate,
  appendAuthorityManifest,
  createAuthorityBootstrapRecords,
  rotateAuthorityRecords,
} from "../../services/event-authority-service.js";
import { canonicalEventContext } from "../../services/event-context-service.js";
import { requireCanonicalUtcTimestamp } from "../../utils/timestamps.js";
import {
  requireDataObject,
  assertAllowedKeys,
  requiredValue,
  optionalValue,
} from "../../validation/event-domain-common.js";

/** Public event-owned authority contract; private MajikKey material is never exposed. */
export interface EventAuthority {
  readonly authorityId: EventAuthorityIdentity["authorityId"];
  /** Detached public authority identity, including active signer and key IDs. */
  readonly identity: Readonly<EventAuthorityIdentity>;
  /** Current key lock state, rotation revision, roster reference, and context reference. */
  readonly state: Readonly<EventAuthorityState>;
  /** Detached current signer roster, or undefined before trust bootstrap. */
  readonly signerRoster: Readonly<AuthoritySignerRosterSnapshot> | undefined;
  /** Detached list of current authority-signed issuer grants. */
  readonly issuerDelegations: readonly AuthorityIssuerDelegation[];

  /** Lock the event's active MajikKey handle and disable further signing. */
  lock(): void;
  /** Unlock the persisted event key with the vault passphrase supplied by the host. */
  unlock(vaultPassphrase: string): Promise<void>;
  /** Create the initial signed authority manifest, roster, trust anchor, and event context. */
  createBootstrap(
    input: EventAuthorityBootstrapInput,
  ): Promise<EventAuthorityBootstrapResult>;
  /** Enroll a distinct issuer signer and append a bounded `ticket.issue` delegation. */
  delegateIssuer(
    input: EventIssuerDelegationInput,
  ): Promise<EventIssuerDelegationResult>;
  /** Remove an active issuer from the current signed roster and delegation manifest. */
  revokeIssuer(
    input: EventIssuerRevocationInput,
  ): Promise<EventIssuerRevocationResult>;
  /** Perform a dual-control transition to a replacement event authority key. */
  rotateKey(
    input: EventAuthorityKeyRotationInput,
  ): Promise<EventAuthorityKeyRotationResult>;
  /** Publish the current event state as the next signed authority-context revision. */
  publishContext(): Promise<EventAuthorityContextPublishResult>;
  /** Throw unless the event's latest context is present and current in its trust bundle. */
  assertContextCurrent(): void;
  /** Throw unless the issuer is currently trusted and authorized for the requested policy. */
  assertIssuerDelegated(issuerId: string, signingPolicy: unknown): void;
  /** Build MajikTicket's signing ports without exposing the private event key handle. */
  createTicketSigningProvider(
    additionalSigners?: readonly MajikKeySignerBinding[],
  ): MajikKeySigningProvider;
  /** @internal Key-free persisted authority state; never includes MajikKey. */
  toSnapshot(): EventAuthoritySnapshot;
  /** @internal Registry-only encrypted MajikKey JSON for the V1 event envelope. */
  toPersistenceKeyJSON(): MajikKeyJSON;
}

/** Internal construction inputs for an event authority; consumers use the event factory. */
export interface EventAuthorityCreationOptions {
  readonly key: MajikKey;
  readonly identity: EventAuthorityIdentity;
  readonly rotationRevision?: number;
  readonly allowLocked?: boolean;
  /** Internal event-state projection; it never returns a key or online join credential. */
  readonly contextProvider?: () => EventAuthorityContextState;
  /** Existing key-free signed authority records; accepted only by the restore path. */
  readonly snapshot?: EventAuthoritySnapshot;
}

/** Internal event-owned authority implementation; private key material remains inside MajikKey. */
class EventAuthorityImpl implements EventAuthority {
  #majikKey: MajikKey;
  #identity: EventAuthorityIdentity;
  #rotationRevision: number;
  readonly #contextProvider: (() => EventAuthorityContextState) | undefined;
  #trustAnchor: AuthorityTrustAnchor | undefined;
  #bundle: AuthorityTrustBundle | undefined;
  #checkpoint: AuthorityManifestCheckpoint | undefined;
  #authorityContext: AuthorityContextReference | undefined;
  #contextFingerprint: string | undefined;

  readonly authorityId: EventAuthorityIdentity["authorityId"];

  constructor(options: EventAuthorityCreationOptions) {
    if (!(options.key instanceof MajikKey))
      throw new TypeError(
        "EventAuthority requires an actual MajikKey instance.",
      );
    if (!options.key.isCoreComplete)
      throw new TypeError("EventAuthority requires a core-complete MajikKey.");
    if (!options.allowLocked && !options.key.isUnlocked) {
      throw new TypeError(
        "A newly created EventAuthority requires an unlocked MajikKey.",
      );
    }
    const rotationRevision = options.rotationRevision ?? 0;
    if (!Number.isSafeInteger(rotationRevision) || rotationRevision < 0) {
      throw new RangeError(
        "Authority rotation revision must be a non-negative safe integer.",
      );
    }
    this.#majikKey = options.key;
    this.#identity = parseEventAuthorityIdentity(options.identity, options.key);
    this.#rotationRevision = rotationRevision;
    this.#contextProvider = options.contextProvider;
    this.authorityId = this.#identity.authorityId;
    if (options.snapshot !== undefined) {
      const restored = validateEventAuthoritySnapshot(
        options.snapshot,
        this.#identity,
      );
      this.#rotationRevision = restored.rotationRevision;
      this.#trustAnchor = restored.trustAnchor;
      this.#bundle = restored.trustBundle;
      this.#checkpoint = restored.checkpoint;
      this.#authorityContext = restored.authorityContext;
      this.#contextFingerprint = restored.contextFingerprint;
    }
    Object.freeze(this);
  }

  get identity(): Readonly<EventAuthorityIdentity> {
    return cloneIdentity(this.#identity);
  }

  get state(): Readonly<EventAuthorityState> {
    const latest = this.#bundle?.manifests.at(-1);
    const roster = latest?.payload.roster;
    return Object.freeze({
      lockState: this.#majikKey.isUnlocked ? "unlocked" : "locked",
      activeAuthorityKeyId: this.#identity.authorityKeyId,
      rotationRevision: this.#rotationRevision,
      ...(latest === undefined
        ? {}
        : { manifestRevision: latest.payload.revision }),
      ...(roster === undefined
        ? {}
        : {
            signerRoster: Object.freeze({
              version: roster.version,
              digest: roster.digest,
            }) satisfies TicketTrustReference,
          }),
      ...(this.#authorityContext === undefined
        ? {}
        : { authorityContext: this.#authorityContext }),
    });
  }

  get signerRoster(): Readonly<AuthoritySignerRosterSnapshot> | undefined {
    const roster = this.#bundle?.manifests.at(-1)?.payload.roster;
    return roster === undefined ? undefined : cloneRoster(roster);
  }

  get issuerDelegations(): readonly AuthorityIssuerDelegation[] {
    const delegations =
      this.#bundle?.manifests.at(-1)?.payload.issuerDelegations ?? [];
    return Object.freeze(
      delegations.map((entry) =>
        Object.freeze({
          issuerId: entry.issuerId,
          signerId: entry.signerId,
          scopes: Object.freeze([...entry.scopes]),
          notBefore: entry.notBefore,
          expiresAt: entry.expiresAt,
        }),
      ),
    );
  }

  lock(): void {
    this.#majikKey.lock();
  }

  async unlock(vaultPassphrase: string): Promise<void> {
    if (
      typeof vaultPassphrase !== "string" ||
      vaultPassphrase.trim().length === 0
    ) {
      throw new TypeError("An event authority vault passphrase is required.");
    }
    if (this.#majikKey.isUnlocked) return;
    await this.#majikKey.unlock(vaultPassphrase);
    if (!this.#majikKey.isUnlocked || !this.#majikKey.isCoreComplete) {
      throw new Error(
        "MajikKey did not restore the complete unlocked authority state.",
      );
    }
  }

  createTicketSigningProvider(
    additionalSigners: readonly MajikKeySignerBinding[] = [],
  ): MajikKeySigningProvider {
    this.#assertUnlocked();
    if (!Array.isArray(additionalSigners)) {
      throw new TypeError("Issuer signer bindings must be an array.");
    }
    if (
      additionalSigners.some((signer) => !signer || signer.role === "authority")
    ) {
      throw new TypeError(
        "Additional signer bindings cannot introduce another authority role; the event key owns that role.",
      );
    }
    return new MajikKeySigningProvider({
      signers: [
        {
          signerId: this.#identity.signerId,
          keyId: this.#identity.authorityKeyId,
          role: "authority",
          key: this.#majikKey,
          principalId: this.authorityId,
        },
        ...additionalSigners,
      ],
      authorities: [
        {
          authorityId: this.authorityId,
          signerId: this.#identity.signerId,
        },
      ],
    });
  }

  async createBootstrap(
    input: EventAuthorityBootstrapInput,
  ): Promise<EventAuthorityBootstrapResult> {
    this.#assertUnlocked();
    if (this.#bundle !== undefined)
      throw new TypeError("Event authority has already been bootstrapped.");
    const context = this.#requireContext();
    const artifacts = await createAuthorityBootstrapRecords({
      key: this.#majikKey,
      identity: this.#identity,
      bootstrap: input,
      context,
    });
    this.#trustAnchor = artifacts.trustAnchor;
    this.#bundle = artifacts.trustBundle;
    this.#checkpoint = artifacts.checkpoint;
    this.#authorityContext = artifacts.authorityContext;
    this.#contextFingerprint = artifacts.contextFingerprint;
    return Object.freeze({
      trustAnchor: artifacts.trustAnchor,
      trustBundle: artifacts.trustBundle,
      checkpoint: artifacts.checkpoint,
      authorityContext: artifacts.authorityContext,
      authoritySigner: cloneIdentity(this.#identity).signer,
    });
  }

  async delegateIssuer(
    input: EventIssuerDelegationInput,
  ): Promise<EventIssuerDelegationResult> {
    this.#assertUnlocked();
    const bundle = this.#requireBundle();
    const roster = this.#requireRoster();
    if (
      this.issuerDelegations.some((entry) => entry.issuerId === input.issuerId)
    ) {
      throw new TypeError(
        "This issuer already has an active delegation; revoke it before replacing it.",
      );
    }
    assertIssuerDelegationInput(input);
    const delegation = stripDelegationSigner(input);
    const result = await appendAuthorityManifest({
      key: this.#majikKey,
      identity: this.#identity,
      bundle,
      rosterSigners: roster.signers
        .filter((entry) => entry.signerId !== this.#identity.signerId)
        .concat(input.signer),
      delegations: [...this.issuerDelegations, delegation],
      issuedAt: new Date().toISOString(),
    });
    this.#bundle = result.trustBundle;
    this.#checkpoint = result.checkpoint;
    return Object.freeze({
      delegation,
      manifest: result.manifest,
      roster: result.roster,
      trustBundle: result.trustBundle,
      checkpoint: result.checkpoint,
    });
  }

  async revokeIssuer(
    input: EventIssuerRevocationInput,
  ): Promise<EventIssuerRevocationResult> {
    this.#assertUnlocked();
    const bundle = this.#requireBundle();
    const roster = this.#requireRoster();
    const issuerId = parseIssuerId(input.issuerId);
    const signerId = parseSignerId(input.signerId);
    const revokedAt = requireCanonicalUtcTimestamp(input.revokedAt, "revokedAt");
    const maxClockSkewMs =
      bundle.manifests.at(-1)!.payload.policy.maxClockSkewMs;
    if (Date.parse(revokedAt) > Date.now() + maxClockSkewMs) {
      throw new RangeError(
        "Issuer revocation cannot be future-dated beyond the authority policy clock skew.",
      );
    }
    if (
      typeof input.reason !== "string" ||
      input.reason.trim().length === 0 ||
      input.reason.length > 512
    ) {
      throw new TypeError(
        "Issuer revocation reason must be a non-empty string of at most 512 characters.",
      );
    }
    const existing = this.issuerDelegations.find(
      (entry) => entry.issuerId === issuerId && entry.signerId === signerId,
    );
    if (!existing)
      throw new TypeError(
        "No active issuer delegation matches issuerId and signerId.",
      );
    const delegations = this.issuerDelegations.filter(
      (entry) => entry.issuerId !== issuerId || entry.signerId !== signerId,
    );
    const result = await appendAuthorityManifest({
      key: this.#majikKey,
      identity: this.#identity,
      bundle,
      // Remove the revoked signer from the current roster as well as removing
      // its delegation. Historical manifests retain the prior signed roster.
      rosterSigners: roster.signers.filter(
        (entry) =>
          entry.signerId !== this.#identity.signerId &&
          entry.signerId !== signerId,
      ),
      delegations,
      issuedAt: revokedAt,
    });
    this.#bundle = result.trustBundle;
    this.#checkpoint = result.checkpoint;
    return Object.freeze({
      issuerId,
      signerId,
      revokedAt,
      reason: input.reason,
      manifest: result.manifest,
      roster: result.roster,
      trustBundle: result.trustBundle,
      checkpoint: result.checkpoint,
    });
  }

  async publishContext(): Promise<EventAuthorityContextPublishResult> {
    this.#assertUnlocked();
    const bundle = this.#requireBundle();
    const latestManifest = bundle.manifests.at(-1)!;
    const context = this.#requireContext();
    const issuedAt = new Date().toISOString();
    const artifacts = await appendAuthorityContextUpdate({
      key: this.#majikKey,
      identity: this.#identity,
      bundle,
      context,
      issuedAt,
      validUntil: latestManifest.payload.validUntil,
    });
    this.#bundle = artifacts.trustBundle;
    this.#authorityContext = artifacts.authorityContext;
    this.#contextFingerprint = artifacts.contextFingerprint;
    return Object.freeze({
      authorityContext: artifacts.authorityContext,
      trustBundle: artifacts.trustBundle,
      contextRevision: artifacts.authorityContext.revision,
    });
  }

  assertContextCurrent(): void {
    if (
      this.#bundle === undefined ||
      this.#authorityContext === undefined ||
      this.#contextFingerprint === undefined
    ) {
      throw new TypeError(
        "Event authority must be bootstrapped before ticket issuance.",
      );
    }
    const current = this.#requireContext();
    const fingerprint = contextFingerprint(current);
    if (fingerprint !== this.#contextFingerprint) {
      throw new TypeError(
        "Signed event authority context is stale; publish a new context revision before ticket issuance.",
      );
    }
  }

  assertIssuerDelegated(issuerId: string, signingPolicy: unknown): void {
    this.#assertUnlocked();
    const roster = this.#requireRoster();
    const delegations = this.issuerDelegations;
    if (
      typeof issuerId !== "string" ||
      issuerId.trim() !== issuerId ||
      issuerId.length === 0
    ) {
      throw new TypeError("issuerId must be a non-empty opaque identifier.");
    }
    if (
      typeof signingPolicy !== "object" ||
      signingPolicy === null ||
      Array.isArray(signingPolicy)
    ) {
      throw new TypeError("Ticket signing policy must be an object.");
    }
    const policy = signingPolicy as Record<string, unknown>;
    const identity = this.#identity;
    if (
      policy.authoritySignerId !== identity.signerId ||
      policy.authorityKeyId !== identity.authorityKeyId
    ) {
      throw new TypeError(
        "Ticket signing policy must use this event's current authority signer and key.",
      );
    }
    if (
      policy.issuerSignerId === identity.signerId ||
      policy.issuerKeyId === identity.authorityKeyId
    ) {
      throw new TypeError(
        "Event authority and issuer must use separate signer IDs and authority key IDs.",
      );
    }
    const rosterReference = policy.roster as
      | {
          readonly version?: unknown;
          readonly digest?: { equals?: (other: unknown) => boolean };
        }
      | undefined;
    if (
      rosterReference?.version !== roster.version ||
      typeof rosterReference.digest?.equals !== "function" ||
      !rosterReference.digest.equals(roster.digest)
    ) {
      throw new TypeError(
        "Ticket signing policy must pin the current authenticated authority signer roster.",
      );
    }
    const signer = roster.signers.find(
      (entry) => entry.signerId === policy.issuerSignerId,
    );
    if (
      !signer ||
      signer.role !== "issuer" ||
      signer.principalId !== issuerId ||
      signer.keyId !== policy.issuerKeyId
    ) {
      throw new TypeError(
        "Issuer signer is not enrolled for this issuer principal in the event authority roster.",
      );
    }
    const delegation = delegations.find(
      (entry) =>
        entry.issuerId === issuerId && entry.signerId === signer.signerId,
    );
    const now = Date.now();
    if (
      !delegation ||
      !delegation.scopes.includes(TICKET_ISSUANCE_SCOPE) ||
      now < Date.parse(delegation.notBefore) ||
      now >= Date.parse(delegation.expiresAt)
    ) {
      throw new TypeError(
        "Issuer does not have a currently active authority-signed ticket.issue delegation.",
      );
    }
    const algorithms = policy.requiredAlgorithms;
    const issuerAlgorithms = signer.algorithmCapabilities;
    if (
      !Array.isArray(algorithms) ||
      algorithms.length === 0 ||
      new Set(algorithms).size !== algorithms.length ||
      algorithms.some(
        (algorithm) =>
          typeof algorithm !== "string" ||
          !identity.signer.algorithmCapabilities.includes(algorithm as never) ||
          !issuerAlgorithms.includes(algorithm as never),
      )
    ) {
      throw new TypeError(
        "Ticket signing algorithms must be a non-empty unique subset supported by both the event authority and delegated issuer.",
      );
    }
  }

  async rotateKey(
    input: EventAuthorityKeyRotationInput,
  ): Promise<EventAuthorityKeyRotationResult> {
    this.#assertUnlocked();
    const bundle = this.#requireBundle();
    const roster = this.#requireRoster();
    const context = this.#requireContext();
    if (
      typeof input.reason !== "string" ||
      input.reason.trim().length === 0 ||
      input.reason.length > 512
    ) {
      throw new TypeError(
        "Key rotation reason must be a non-empty string of at most 512 characters.",
      );
    }
    const effectiveAt = requireCanonicalUtcTimestamp(input.effectiveAt, "effectiveAt");
    const source = parseMajikEventKeySource(input.nextKeySource);
    const previousKey = this.#majikKey;
    const previousKeyFingerprint = previousKey.fingerprint;
    let nextKey: MajikKey | undefined;
    let recoveryPhrase: string | undefined;
    try {
      try {
        switch (source.kind) {
          case "generate":
            recoveryPhrase = await MajikKey.generateMnemonic(
              256,
              source.mnemonicLanguage ?? "en",
            );
            nextKey = await MajikKey.create(
              recoveryPhrase,
              source.vaultPassphrase,
              source.label,
              {
                mnemonicLanguage: source.mnemonicLanguage ?? "en",
              },
            );
            break;
          case "mnemonic":
            nextKey = await MajikKey.create(
              source.mnemonic,
              source.vaultPassphrase,
              source.label,
              {
                mnemonicLanguage: source.mnemonicLanguage ?? "en",
              },
            );
            break;
          case "instance":
            nextKey = source.key;
            break;
          case "dangerous-json":
            nextKey = MajikKey.fromDangerousJSON(source.json);
            break;
        }
      } catch {
        // Keep MajikKey import/derivation errors from reflecting sensitive source data.
        throw new TypeError(
          "MajikEvent could not initialize the replacement authority key source. Verify the mnemonic checksum, supported language, vault passphrase policy, or dangerous key data.",
        );
      }
      if (
        !(nextKey instanceof MajikKey) ||
        !nextKey.isUnlocked ||
        !nextKey.isCoreComplete
      ) {
        throw new TypeError(
          "Replacement authority key must be an unlocked, core-complete MajikKey.",
        );
      }
      if (nextKey.fingerprint === previousKey.fingerprint) {
        throw new TypeError(
          "Authority key rotation requires a distinct MajikKey fingerprint.",
        );
      }
      const identifiers = new UUIDv4Generator();
      const signerId = parseSignerId(identifiers.generate());
      const authorityKeyId = parseAuthorityKeyId(identifiers.generate());
      const provider = new MajikKeySigningProvider({
        signers: [
          {
            signerId,
            keyId: authorityKeyId,
            role: "authority",
            key: nextKey,
            principalId: this.authorityId,
          },
        ],
        authorities: [{ authorityId: this.authorityId, signerId }],
      });
      const nextSigner = await provider.resolveSigner(signerId);
      const nextPublicIdentity = await provider.resolveAuthority(
        this.authorityId,
      );
      if (nextSigner === undefined || nextPublicIdentity === undefined) {
        throw new Error(
          "Replacement authority signer identity could not be resolved.",
        );
      }
      const nextIdentity = parseEventAuthorityIdentity(
        {
          authorityId: this.authorityId,
          signerId,
          authorityKeyId,
          keyFingerprint: nextKey.fingerprint,
          signer: nextSigner,
          publicIdentity: nextPublicIdentity,
        },
        nextKey,
      );
      const artifacts = await rotateAuthorityRecords({
        oldKey: previousKey,
        oldIdentity: this.#identity,
        newKey: nextKey,
        newIdentity: nextIdentity,
        bundle,
        roster,
        context,
        effectiveAt,
      });
      this.#majikKey = nextKey;
      this.#identity = nextIdentity;
      this.#rotationRevision += 1;
      this.#bundle = artifacts.trustBundle;
      this.#checkpoint = artifacts.checkpoint;
      this.#authorityContext = artifacts.authorityContext;
      this.#contextFingerprint = artifacts.contextFingerprint;
      previousKey.lock();
      return Object.freeze({
        transition: artifacts.transition,
        manifest: artifacts.manifest,
        trustBundle: artifacts.trustBundle,
        checkpoint: artifacts.checkpoint,
        identity: cloneIdentity(nextIdentity),
        previousKeyFingerprint,
        reason: input.reason,
        nextSigner: artifacts.transition.nextSigner,
        ...(recoveryPhrase === undefined ? {} : { recoveryPhrase }),
      });
    } catch (error) {
      if (nextKey !== undefined && nextKey !== previousKey) nextKey.lock();
      throw error;
    }
  }

  toSnapshot(): EventAuthoritySnapshot {
    return cloneAuthoritySnapshot({
      identity: this.#identity,
      rotationRevision: this.#rotationRevision,
      ...(this.#trustAnchor === undefined
        ? {}
        : { trustAnchor: this.#trustAnchor }),
      ...(this.#bundle === undefined ? {} : { trustBundle: this.#bundle }),
      ...(this.#checkpoint === undefined
        ? {}
        : { checkpoint: this.#checkpoint }),
      ...(this.#authorityContext === undefined
        ? {}
        : { authorityContext: this.#authorityContext }),
      ...(this.#contextFingerprint === undefined
        ? {}
        : { contextFingerprint: this.#contextFingerprint }),
    });
  }

  toPersistenceKeyJSON(): MajikKeyJSON {
    // MajikKey's registry-only form contains AES-GCM-encrypted secret entries.
    // The raw-dangerous representation is deliberately never requested here.
    return this.#majikKey.toJSON({ legacy: false });
  }

  #assertUnlocked(): void {
    if (!this.#majikKey.isUnlocked || !this.#majikKey.isCoreComplete) {
      throw new TypeError(
        "Event authority signing requires an explicitly unlocked, core-complete MajikKey.",
      );
    }
  }

  #requireBundle(): AuthorityTrustBundle {
    if (this.#bundle === undefined || this.#checkpoint === undefined) {
      throw new TypeError(
        "Event authority must be bootstrapped before this operation.",
      );
    }
    return this.#bundle;
  }

  #requireRoster(): AuthoritySignerRosterSnapshot {
    const roster = this.#bundle?.manifests.at(-1)?.payload.roster;
    if (roster === undefined)
      throw new TypeError(
        "Event authority has no authenticated signer roster; bootstrap first.",
      );
    return roster;
  }

  #requireContext(): EventAuthorityContextState {
    if (this.#contextProvider === undefined) {
      throw new TypeError(
        "EventAuthority requires an event context provider for signed event-entry@1 context.",
      );
    }
    return this.#contextProvider();
  }
}

Object.freeze(EventAuthorityImpl.prototype);
Object.freeze(EventAuthorityImpl);

/** Internal constructor; concrete implementation and private key stay module-private. */
export function createEventAuthority(
  options: EventAuthorityCreationOptions,
): EventAuthority {
  return new EventAuthorityImpl(options);
}

/** @internal Reconstruct a locked authority from a validated V1 event snapshot. */
export function restoreEventAuthority(options: {
  readonly key: MajikKey;
  readonly snapshot: EventAuthoritySnapshot;
  readonly contextProvider: () => EventAuthorityContextState;
}): EventAuthority {
  return new EventAuthorityImpl({
    key: options.key,
    identity: options.snapshot.identity,
    rotationRevision: options.snapshot.rotationRevision,
    allowLocked: true,
    contextProvider: options.contextProvider,
    snapshot: options.snapshot,
  });
}

function stripDelegationSigner(
  input: EventIssuerDelegationInput,
): AuthorityIssuerDelegation {
  return Object.freeze({
    issuerId: parseIssuerId(input.issuerId),
    signerId: parseSignerId(input.signerId),
    scopes: Object.freeze([...input.scopes]),
    notBefore: requireCanonicalUtcTimestamp(input.notBefore, "delegation.notBefore"),
    expiresAt: requireCanonicalUtcTimestamp(input.expiresAt, "delegation.expiresAt"),
  });
}

function assertIssuerDelegationInput(input: EventIssuerDelegationInput): void {
  if (!input || typeof input !== "object" || !input.signer) {
    throw new TypeError(
      "Issuer delegation must include a public signer descriptor.",
    );
  }
  const issuerId = parseIssuerId(input.issuerId);
  const signerId = parseSignerId(input.signerId);
  const signer = input.signer;
  if (
    signer.role !== "issuer" ||
    signer.signerId !== signerId ||
    signer.principalId !== issuerId
  ) {
    throw new TypeError(
      "Issuer signer role, principalId and signerId must match the delegation.",
    );
  }
  if (typeof signer.keyId !== "string" || signer.keyId.length === 0) {
    throw new TypeError(
      "Issuer delegation must identify a distinct signer key.",
    );
  }
  if (
    !Array.isArray(input.scopes) ||
    input.scopes.length === 0 ||
    input.scopes.length > 64 ||
    new Set(input.scopes).size !== input.scopes.length ||
    input.scopes.some(
      (scope) =>
        typeof scope !== "string" ||
        scope.trim() !== scope ||
        scope.length === 0 ||
        scope.length > 128,
    ) ||
    !input.scopes.includes(TICKET_ISSUANCE_SCOPE)
  ) {
    throw new TypeError(
      "Issuer delegation scopes must be unique bounded strings and include ticket.issue.",
    );
  }
  const notBefore = requireCanonicalUtcTimestamp(input.notBefore, "delegation.notBefore");
  const expiresAt = requireCanonicalUtcTimestamp(input.expiresAt, "delegation.expiresAt");
  if (Date.parse(expiresAt) <= Date.parse(notBefore)) {
    throw new RangeError(
      "Issuer delegation expiresAt must be later than notBefore.",
    );
  }
  if (
    signer.notBefore !== undefined &&
    Date.parse(notBefore) <
      Date.parse(requireCanonicalUtcTimestamp(signer.notBefore, "signer.notBefore"))
  ) {
    throw new RangeError(
      "Issuer delegation cannot begin before the signer key is active.",
    );
  }
  if (
    signer.expiresAt !== undefined &&
    Date.parse(expiresAt) >
      Date.parse(requireCanonicalUtcTimestamp(signer.expiresAt, "signer.expiresAt"))
  ) {
    throw new RangeError(
      "Issuer delegation cannot outlive the signer key descriptor.",
    );
  }
  if (
    signer.scopes !== undefined &&
    !signer.scopes.includes(TICKET_ISSUANCE_SCOPE)
  ) {
    throw new TypeError(
      "Issuer signer descriptor does not authorize ticket.issue.",
    );
  }
}

function cloneIdentity(
  identity: EventAuthorityIdentity,
): Readonly<EventAuthorityIdentity> {
  const signer = Object.freeze({
    ...identity.signer,
    algorithmCapabilities: Object.freeze([
      ...identity.signer.algorithmCapabilities,
    ]),
    verificationKeys: Object.freeze(
      identity.signer.verificationKeys.map((key) => Object.freeze({ ...key })),
    ),
    ...(identity.signer.scopes === undefined
      ? {}
      : { scopes: Object.freeze([...identity.signer.scopes]) }),
  });
  const publicIdentity = Object.freeze({
    ...identity.publicIdentity,
    publicKey: identity.publicIdentity.publicKey.slice(),
    algorithmCapabilities: Object.freeze([
      ...identity.publicIdentity.algorithmCapabilities,
    ]),
  });
  return Object.freeze({ ...identity, signer, publicIdentity });
}

function cloneRoster(
  roster: AuthoritySignerRosterSnapshot,
): AuthoritySignerRosterSnapshot {
  return Object.freeze({
    authorityId: roster.authorityId,
    version: roster.version,
    issuedAt: roster.issuedAt,
    ...(roster.expiresAt === undefined ? {} : { expiresAt: roster.expiresAt }),
    digest: roster.digest,
    signers: Object.freeze(
      roster.signers.map((signer) =>
        Object.freeze({
          ...signer,
          algorithmCapabilities: Object.freeze([
            ...signer.algorithmCapabilities,
          ]),
          verificationKeys: Object.freeze(
            signer.verificationKeys.map((entry) => Object.freeze({ ...entry })),
          ),
          ...(signer.scopes === undefined
            ? {}
            : { scopes: Object.freeze([...signer.scopes]) }),
        }),
      ),
    ),
    groups: Object.freeze(
      roster.groups.map((group) =>
        Object.freeze({
          groupId: group.groupId,
          signerIds: Object.freeze([...group.signerIds]),
        }),
      ),
    ),
  });
}

function contextFingerprint(context: EventAuthorityContextState): string {
  return JSON.stringify({
    state: context.state,
    payload: JSON.parse(canonicalEventContext(context.payload)) as unknown,
  });
}

function cloneAuthorityValue<T>(value: T, ancestors = new Set<object>()): T {
  if (value === null || typeof value !== "object") return value;
  if (value instanceof Uint8Array) return value.slice() as T;
  if (value instanceof ArrayBuffer) return value.slice(0) as T;
  if (isTicketDigest(value)) return parseTicketDigest(value.toJSON()) as T;
  if (ancestors.has(value))
    throw new TypeError("Authority snapshot cannot contain cycles.");
  ancestors.add(value);
  try {
    if (Array.isArray(value)) {
      return Object.freeze(
        value.map((entry) => cloneAuthorityValue(entry, ancestors)),
      ) as T;
    }
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) {
      throw new TypeError(
        "Authority snapshot contains an unsupported object instance.",
      );
    }
    const output: Record<string, unknown> = Object.create(null) as Record<
      string,
      unknown
    >;
    for (const key of Reflect.ownKeys(value)) {
      if (typeof key !== "string")
        throw new TypeError("Authority snapshot cannot contain symbol keys.");
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      if (!descriptor || !("value" in descriptor) || !descriptor.enumerable) {
        throw new TypeError(
          "Authority snapshot members must be own enumerable data properties.",
        );
      }
      if (descriptor.value === undefined) continue;
      Object.defineProperty(output, key, {
        value: cloneAuthorityValue(descriptor.value, ancestors),
        enumerable: true,
        configurable: false,
        writable: false,
      });
    }
    return Object.freeze(output) as T;
  } finally {
    ancestors.delete(value);
  }
}

function cloneAuthoritySnapshot(
  snapshot: EventAuthoritySnapshot,
): EventAuthoritySnapshot {
  return cloneAuthorityValue(snapshot);
}

function validateEventAuthoritySnapshot(
  value: unknown,
  activeIdentity: EventAuthorityIdentity,
): EventAuthoritySnapshot {
  const source = requireDataObject(value, "EventAuthority snapshot");
  assertAllowedKeys(
    source,
    [
      "identity",
      "rotationRevision",
      "trustAnchor",
      "trustBundle",
      "checkpoint",
      "authorityContext",
      "contextFingerprint",
    ],
    "EventAuthority snapshot",
  );
  const identitySource = requireDataObject(
    requiredValue(source, "identity"),
    "EventAuthority snapshot identity",
  );
  assertAllowedKeys(
    identitySource,
    [
      "authorityId",
      "signerId",
      "authorityKeyId",
      "keyFingerprint",
      "signer",
      "publicIdentity",
    ],
    "EventAuthority snapshot identity",
  );
  const snapshotSigner = requireDataObject(
    requiredValue(identitySource, "signer"),
    "EventAuthority snapshot signer",
  );
  const snapshotPublicIdentity = requireDataObject(
    requiredValue(identitySource, "publicIdentity"),
    "EventAuthority snapshot public identity",
  );
  if (
    identitySource.authorityId !== activeIdentity.authorityId ||
    identitySource.signerId !== activeIdentity.signerId ||
    identitySource.authorityKeyId !== activeIdentity.authorityKeyId ||
    identitySource.keyFingerprint !== activeIdentity.keyFingerprint ||
    !samePublicSigner(
      snapshotSigner,
      activeIdentity.signer as unknown as Record<string, unknown>,
    ) ||
    !samePublicAuthority(
      snapshotPublicIdentity,
      activeIdentity.publicIdentity as unknown as Record<string, unknown>,
    )
  ) {
    throw new TypeError(
      "Restored EventAuthority snapshot identity does not match its active key identity.",
    );
  }
  const rotationRevision = requiredValue(source, "rotationRevision");
  if (
    typeof rotationRevision !== "number" ||
    !Number.isSafeInteger(rotationRevision) ||
    rotationRevision < 0
  ) {
    throw new RangeError(
      "EventAuthority snapshot rotationRevision must be a non-negative safe integer.",
    );
  }
  const trustAnchorValue = optionalValue(source, "trustAnchor");
  const trustBundleValue = optionalValue(source, "trustBundle");
  const checkpointValue = optionalValue(source, "checkpoint");
  const authorityContextValue = optionalValue(source, "authorityContext");
  const fingerprintValue = optionalValue(source, "contextFingerprint");
  const values = [
    trustAnchorValue,
    trustBundleValue,
    checkpointValue,
    authorityContextValue,
    fingerprintValue,
  ];
  const hasBootstrapState = values.some((entry) => entry !== undefined);
  if (!hasBootstrapState) {
    if (rotationRevision !== 0)
      throw new TypeError(
        "An unbootstrapped authority cannot have a non-zero rotation revision.",
      );
    return Object.freeze({ identity: activeIdentity, rotationRevision });
  }
  if (values.some((entry) => entry === undefined)) {
    throw new TypeError(
      "Bootstrapped EventAuthority snapshots must include anchor, bundle, checkpoint, context and fingerprint.",
    );
  }

  const anchor = requireDataObject(trustAnchorValue, "Authority trust anchor");
  if (
    anchor.schema !== "MJKTIX-AUTHORITY-TRUST-ANCHOR" ||
    anchor.version !== 1 ||
    anchor.authorityId !== activeIdentity.authorityId ||
    anchor.minimumManifestRevision !== 1 ||
    typeof anchor.provisionedAt !== "string" ||
    !Number.isFinite(Date.parse(anchor.provisionedAt))
  ) {
    throw new TypeError(
      "EventAuthority snapshot trust anchor does not match the authority identity.",
    );
  }
  const rootSigner = requireDataObject(
    requiredValue(anchor, "rootSigner"),
    "Authority trust-anchor root signer",
  );
  const rootAuthority = requireDataObject(
    requiredValue(anchor, "rootAuthority"),
    "Authority trust-anchor root identity",
  );
  if (
    rootSigner.role !== "authority" ||
    rootAuthority.authorityId !== activeIdentity.authorityId ||
    rootAuthority.keyId !== rootSigner.keyId ||
    rootAuthority.publicKeyFingerprint !== rootSigner.publicKeyFingerprint ||
    !(rootAuthority.publicKey instanceof Uint8Array) ||
    rootAuthority.publicKey.byteLength !== 32
  ) {
    throw new TypeError(
      "Authority trust-anchor root signer and public identity do not agree.",
    );
  }
  const bundle = requireDataObject(trustBundleValue, "Authority trust bundle");
  if (
    bundle.schema !== "MJKTIX-AUTHORITY-TRUST-BUNDLE" ||
    bundle.version !== 1 ||
    bundle.authorityId !== activeIdentity.authorityId ||
    !Array.isArray(bundle.manifests) ||
    bundle.manifests.length === 0 ||
    !Array.isArray(bundle.statusUpdates) ||
    bundle.statusUpdates.length === 0 ||
    !Array.isArray(bundle.contextUpdates) ||
    bundle.contextUpdates.length === 0
  ) {
    throw new TypeError(
      "EventAuthority snapshot trust bundle is incomplete or belongs to another authority.",
    );
  }
  const checkpoint = requireDataObject(
    checkpointValue,
    "Authority manifest checkpoint",
  );
  if (
    checkpoint.schema !== "MJKTIX-AUTHORITY-CHECKPOINT" ||
    checkpoint.version !== 1 ||
    checkpoint.authorityId !== activeIdentity.authorityId ||
    typeof checkpoint.revision !== "number" ||
    !Number.isSafeInteger(checkpoint.revision) ||
    checkpoint.revision !== bundle.manifests.length ||
    !isTicketDigest(checkpoint.digest)
  ) {
    throw new TypeError(
      "EventAuthority snapshot checkpoint is malformed or inconsistent with its manifest bundle.",
    );
  }
  let previousManifestDigest:
    | ReturnType<typeof digestSignedAuthorityManifest>
    | undefined;
  for (let index = 0; index < bundle.manifests.length; index += 1) {
    const entry = bundle.manifests[index] as {
      readonly payload?: {
        readonly schema?: unknown;
        readonly version?: unknown;
        readonly authorityId?: unknown;
        readonly revision?: unknown;
        readonly previousDigest?: unknown;
      };
    };
    const payload = requireDataObject(
      entry.payload,
      "Authority manifest payload",
    );
    if (
      payload.schema !== "MJKTIX-AUTHORITY-MANIFEST" ||
      payload.version !== 1 ||
      payload.authorityId !== activeIdentity.authorityId ||
      payload.revision !== index + 1
    ) {
      throw new TypeError(
        "Persisted authority manifests must be a contiguous V1 chain for this authority.",
      );
    }
    const previousDigest = payload.previousDigest;
    if (index === 0) {
      if (previousDigest !== undefined)
        throw new TypeError(
          "The initial authority manifest cannot have a predecessor digest.",
        );
    } else if (
      !isTicketDigest(previousDigest) ||
      previousManifestDigest === undefined ||
      !previousDigest.equals(previousManifestDigest)
    ) {
      throw new TypeError(
        "Persisted authority manifest predecessor digest does not match its previous revision.",
      );
    }
    previousManifestDigest = digestSignedAuthorityManifest(entry as never);
  }
  const firstManifest = bundle.manifests[0] as {
    readonly payload?: {
      readonly revision?: unknown;
      readonly signer?: Record<string, unknown>;
      readonly authority?: Record<string, unknown>;
    };
  };
  const latestManifest = bundle.manifests[bundle.manifests.length - 1] as {
    readonly payload?: {
      readonly revision?: unknown;
      readonly signer?: {
        readonly signerId?: unknown;
        readonly keyId?: unknown;
        readonly publicKeyFingerprint?: unknown;
      };
      readonly authority?: {
        readonly authorityId?: unknown;
        readonly keyId?: unknown;
        readonly publicKeyFingerprint?: unknown;
      };
    };
  };
  if (
    firstManifest.payload?.revision !== 1 ||
    latestManifest.payload?.revision !== bundle.manifests.length ||
    latestManifest.payload.signer?.signerId !== activeIdentity.signerId ||
    latestManifest.payload.signer?.keyId !== activeIdentity.authorityKeyId ||
    latestManifest.payload.signer?.publicKeyFingerprint !==
      activeIdentity.keyFingerprint ||
    latestManifest.payload.authority?.authorityId !==
      activeIdentity.authorityId ||
    latestManifest.payload.authority?.keyId !== activeIdentity.authorityKeyId ||
    latestManifest.payload.authority?.publicKeyFingerprint !==
      activeIdentity.keyFingerprint
  ) {
    throw new TypeError(
      "EventAuthority snapshot active identity does not match its latest signed manifest.",
    );
  }
  const firstManifestRecord = bundle.manifests[0] as {
    readonly payload?: unknown;
  };
  const firstPayload = requireDataObject(
    firstManifestRecord.payload,
    "Initial authority manifest payload",
  );
  const firstSigner = requireDataObject(
    requiredValue(firstPayload, "signer"),
    "Initial authority manifest signer",
  );
  const firstAuthority = requireDataObject(
    requiredValue(firstPayload, "authority"),
    "Initial authority manifest authority",
  );
  if (
    !samePublicSigner(rootSigner, firstSigner) ||
    !samePublicAuthority(rootAuthority, firstAuthority)
  ) {
    throw new TypeError(
      "Persisted trust anchor root identity does not match the first signed authority manifest.",
    );
  }
  const expectedCheckpoint = digestSignedAuthorityManifest(
    bundle.manifests[checkpoint.revision - 1] as never,
  );
  if (!expectedCheckpoint.equals(checkpoint.digest)) {
    throw new TypeError(
      "EventAuthority snapshot checkpoint digest does not match its manifest chain.",
    );
  }
  const initialDigest = anchor.initialManifestDigest as unknown;
  if (initialDigest !== undefined) {
    if (
      !isTicketDigest(initialDigest) ||
      !digestSignedAuthorityManifest(bundle.manifests[0] as never).equals(
        initialDigest,
      )
    ) {
      throw new TypeError(
        "EventAuthority snapshot initial manifest does not match its out-of-band anchor digest.",
      );
    }
  }
  const authorityContext = requireDataObject(
    authorityContextValue,
    "Authority context reference",
  );
  const authorityContextDigest = optionalValue(authorityContext, "digest");
  if (
    authorityContext.authorityId !== activeIdentity.authorityId ||
    !Number.isSafeInteger(authorityContext.revision) ||
    (authorityContext.revision as number) < 1 ||
    typeof authorityContext.profile !== "object" ||
    authorityContext.profile === null ||
    (authorityContext.profile as { readonly id?: unknown }).id !==
      "event-entry" ||
    (authorityContext.profile as { readonly version?: unknown }).version !==
      1 ||
    !isTicketDigest(authorityContextDigest)
  ) {
    throw new TypeError(
      "EventAuthority snapshot context reference is malformed.",
    );
  }
  const eventContextUpdates = bundle.contextUpdates.filter((entry) => {
    const payload = (
      entry as {
        readonly payload?: {
          readonly profile?: {
            readonly id?: unknown;
            readonly version?: unknown;
          };
        };
      }
    ).payload;
    return (
      payload?.profile?.id === "event-entry" && payload?.profile?.version === 1
    );
  });
  let previousContextDigest:
    | ReturnType<typeof digestSignedAuthorityContextUpdate>
    | undefined;
  for (let index = 0; index < eventContextUpdates.length; index += 1) {
    const contextRecord = requireDataObject(
      eventContextUpdates[index],
      "Signed event authority context update",
    );
    const contextPayload = requireDataObject(
      requiredValue(contextRecord, "payload"),
      "Signed event authority context payload",
    );
    if (
      contextPayload.schema !== "MJKTIX-AUTHORITY-CONTEXT" ||
      contextPayload.version !== 1 ||
      contextPayload.authorityId !== activeIdentity.authorityId ||
      contextPayload.revision !== index + 1 ||
      (contextPayload.state !== "active" &&
        contextPayload.state !== "cancelled")
    ) {
      throw new TypeError(
        "Persisted event context updates must form a contiguous V1 revision chain.",
      );
    }
    const prior = optionalValue(contextPayload, "previousDigest");
    if (index === 0) {
      if (prior !== undefined)
        throw new TypeError(
          "The initial event context update cannot have a predecessor digest.",
        );
    } else if (
      !isTicketDigest(prior) ||
      previousContextDigest === undefined ||
      !prior.equals(previousContextDigest)
    ) {
      throw new TypeError(
        "Persisted event context predecessor digest does not match its previous revision.",
      );
    }
    previousContextDigest = digestSignedAuthorityContextUpdate(
      contextRecord as never,
    );
  }
  const matchingContext = eventContextUpdates.find((entry) => {
    const payload = (
      entry as { readonly payload?: { readonly revision?: unknown } }
    ).payload;
    return payload?.revision === authorityContext.revision;
  });
  if (!matchingContext)
    throw new TypeError(
      "EventAuthority snapshot context reference is absent from the signed context bundle.",
    );
  if (
    !digestSignedAuthorityContextUpdate(matchingContext as never).equals(
      authorityContextDigest,
    )
  ) {
    throw new TypeError(
      "EventAuthority snapshot context digest does not match its signed context update.",
    );
  }
  if (
    typeof fingerprintValue !== "string" ||
    fingerprintValue.length === 0 ||
    fingerprintValue.length > 32 * 1024 * 1024
  ) {
    throw new TypeError(
      "EventAuthority snapshot context fingerprint is malformed.",
    );
  }
  const matchedContextRecord = requireDataObject(
    matchingContext,
    "Signed event authority context update",
  );
  const matchedPayload = requireDataObject(
    requiredValue(matchedContextRecord, "payload"),
    "Signed event authority context payload",
  );
  const expectedFingerprint = JSON.stringify({
    state: matchedPayload.state,
    payload: JSON.parse(
      canonicalEventContext(matchedPayload.payload as TicketJsonValue),
    ) as unknown,
  });
  if (fingerprintValue !== expectedFingerprint) {
    throw new TypeError(
      "Persisted EventAuthority context fingerprint does not match its signed context update.",
    );
  }

  return cloneAuthoritySnapshot({
    identity: activeIdentity,
    rotationRevision,
    trustAnchor: trustAnchorValue as AuthorityTrustAnchor,
    trustBundle: trustBundleValue as AuthorityTrustBundle,
    checkpoint: checkpointValue as AuthorityManifestCheckpoint,
    authorityContext: authorityContextValue as AuthorityContextReference,
    contextFingerprint: fingerprintValue,
  });
}

function samePublicSigner(
  left: Record<string, unknown>,
  right: Record<string, unknown>,
): boolean {
  const normalize = (value: unknown): string => {
    if (!Array.isArray(value)) return "";
    return JSON.stringify(
      [...value].sort((a, b) => String(a).localeCompare(String(b))),
    );
  };
  const keys = (value: unknown): string => {
    if (!Array.isArray(value)) return "";
    const rows = value
      .map((entry) => {
        const record =
          entry && typeof entry === "object"
            ? (entry as Record<string, unknown>)
            : {};
        return { id: record.id, publicKey: record.publicKey };
      })
      .sort((a, b) => String(a.id).localeCompare(String(b.id)));
    return JSON.stringify(rows);
  };
  return (
    left.signerId === right.signerId &&
    left.role === right.role &&
    left.keyId === right.keyId &&
    left.publicKeyFingerprint === right.publicKeyFingerprint &&
    left.principalId === right.principalId &&
    normalize(left.algorithmCapabilities) ===
      normalize(right.algorithmCapabilities) &&
    normalize(left.scopes) === normalize(right.scopes) &&
    left.notBefore === right.notBefore &&
    left.expiresAt === right.expiresAt &&
    keys(left.verificationKeys) === keys(right.verificationKeys)
  );
}

function samePublicAuthority(
  left: Record<string, unknown>,
  right: Record<string, unknown>,
): boolean {
  const leftKey = left.publicKey;
  const rightKey = right.publicKey;
  if (
    !(leftKey instanceof Uint8Array) ||
    !(rightKey instanceof Uint8Array) ||
    leftKey.byteLength !== rightKey.byteLength
  )
    return false;
  let difference = 0;
  for (let index = 0; index < leftKey.byteLength; index += 1) {
    difference |= leftKey[index]! ^ rightKey[index]!;
  }
  const algorithms = (value: unknown): string =>
    Array.isArray(value)
      ? JSON.stringify(
          [...value].sort((a, b) => String(a).localeCompare(String(b))),
        )
      : "";
  return (
    difference === 0 &&
    left.authorityId === right.authorityId &&
    left.keyId === right.keyId &&
    left.publicKeyFingerprint === right.publicKeyFingerprint &&
    algorithms(left.algorithmCapabilities) ===
      algorithms(right.algorithmCapabilities)
  );
}
