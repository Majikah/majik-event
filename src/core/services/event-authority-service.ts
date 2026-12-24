import { MajikKey } from "@majikah/majik-key";
import {
  AUTHORITY_CONTEXT_UPDATE_SCHEMA,
  AUTHORITY_MANIFEST_SCHEMA,
  AUTHORITY_MANIFEST_VERSION,
  TICKET_STATUS_UPDATE_SCHEMA,
  TICKET_ISSUANCE_SCOPE,
  MajikKeyAuthorityRecordCrypto,
  createAuthoritySignerRosterDigest,
  createAuthorityKeyTransition,
  digestSignedAuthorityContextUpdate,
  digestSignedAuthorityManifest,
  signAuthorityContextUpdate,
  signAuthorityManifest,
  signTicketStatusUpdate,
  type AuthorityContextReference,
  type AuthorityContextUpdatePayload,
  type AuthorityIssuerDelegation,
  type AuthorityKeyTransition,
  type AuthorityManifestCheckpoint,
  type AuthorityManifestPayload,
  type AuthoritySignerRosterSnapshot,
  type AuthorityTrustAnchor,
  type AuthorityTrustBundle,
  type SignedAuthorityContextUpdate,
  type SignedAuthorityManifest,
  type TicketSignerIdentity,
  parseIssuerId,
  parseSignerId,
} from "@majikah/majik-ticket";
import type { AuthorityRecordSigner } from "@majikah/majik-ticket";
import type { EventAuthorityIdentity } from "../domain/authority/event-authority-identity.js";
import type { EventAuthorityContextState } from "../domain/authority/event-authority-bootstrap.js";
import type { EventIssuerDelegationInput } from "../domain/authority/event-issuer-delegation.js";
import type { EventAuthorityBootstrapInput } from "../domain/authority/event-authority-bootstrap.js";

export interface AuthorityBootstrapArtifacts {
  readonly trustAnchor: AuthorityTrustAnchor;
  readonly trustBundle: AuthorityTrustBundle;
  readonly checkpoint: AuthorityManifestCheckpoint;
  readonly roster: AuthoritySignerRosterSnapshot;
  readonly authorityContext: AuthorityContextReference;
  readonly contextFingerprint: string;
}

export interface AuthorityManifestAppendArtifacts {
  readonly manifest: SignedAuthorityManifest;
  readonly roster: AuthoritySignerRosterSnapshot;
  readonly trustBundle: AuthorityTrustBundle;
  readonly checkpoint: AuthorityManifestCheckpoint;
}

/** Create MajikTicket's canonical record signer around the private event key handle. */
export function createAuthorityRecordSigner(
  key: MajikKey,
  identity: TicketSignerIdentity,
): AuthorityRecordSigner {
  return new MajikKeyAuthorityRecordCrypto({ key, identity });
}

/** Create the initial authority anchor, manifest, status snapshot and event-entry context. */
export async function createAuthorityBootstrapRecords(input: {
  readonly key: MajikKey;
  readonly identity: EventAuthorityIdentity;
  readonly bootstrap: EventAuthorityBootstrapInput;
  readonly context: EventAuthorityContextState;
}): Promise<AuthorityBootstrapArtifacts> {
  assertSigningKey(input.key);
  const issuedAt = canonicalTimestamp(input.bootstrap.issuedAt, "issuedAt");
  const validUntil = canonicalTimestamp(
    input.bootstrap.validUntil,
    "validUntil",
  );
  if (Date.parse(validUntil) <= Date.parse(issuedAt)) {
    throw new RangeError(
      "Authority bootstrap validUntil must be later than issuedAt.",
    );
  }

  const { delegations, issuerSigners } = normalizeDelegations(
    input.bootstrap.issuerDelegations ?? [],
  );
  const signers = normalizeRosterSigners(input.identity.signer, issuerSigners);
  const roster = createRoster(
    input.identity.authorityId,
    "1",
    issuedAt,
    validUntil,
    signers,
  );
  const signer = input.identity.signer;
  const recordSigner = createAuthorityRecordSigner(input.key, signer);

  const manifestPayload: AuthorityManifestPayload = Object.freeze({
    schema: AUTHORITY_MANIFEST_SCHEMA,
    version: AUTHORITY_MANIFEST_VERSION,
    authorityId: input.identity.authorityId,
    revision: 1,
    issuedAt,
    validUntil,
    signer,
    authority: input.identity.publicIdentity,
    roster,
    issuerDelegations: delegations,
    metadataOrigins: Object.freeze([...input.bootstrap.metadataOrigins]),
    policy: Object.freeze({ ...input.bootstrap.policy }),
  });
  const manifest = await signAuthorityManifest(manifestPayload, recordSigner);
  const manifestDigest = digestSignedAuthorityManifest(manifest);

  const anchor: AuthorityTrustAnchor = Object.freeze({
    schema: "MJKTIX-AUTHORITY-TRUST-ANCHOR",
    version: 1,
    authorityId: input.identity.authorityId,
    rootSigner: signer,
    rootAuthority: input.identity.publicIdentity,
    provisionedAt: issuedAt,
    minimumManifestRevision: 1,
    initialManifestDigest: manifestDigest,
  });
  const statusPayload = {
    schema: TICKET_STATUS_UPDATE_SCHEMA,
    version: 1 as const,
    authorityId: input.identity.authorityId,
    revision: 1,
    issuedAt,
    validUntil,
    signer,
    revokedTickets: Object.freeze([]),
  };
  const statusUpdate = await signTicketStatusUpdate(
    statusPayload,
    recordSigner,
  );

  const contextPayload: AuthorityContextUpdatePayload = Object.freeze({
    schema: AUTHORITY_CONTEXT_UPDATE_SCHEMA,
    version: 1,
    authorityId: input.identity.authorityId,
    profile: Object.freeze({ id: "event-entry", version: 1 }),
    revision: 1,
    issuedAt,
    effectiveAt: issuedAt,
    validUntil,
    signer,
    state: input.context.state,
    payload: input.context.payload,
  });
  const contextUpdate = await signAuthorityContextUpdate(
    contextPayload,
    recordSigner,
  );
  const authorityContext: AuthorityContextReference = Object.freeze({
    authorityId: input.identity.authorityId,
    profile: Object.freeze({ id: "event-entry", version: 1 }),
    revision: 1,
    digest: digestSignedAuthorityContextUpdate(contextUpdate),
  });

  const trustBundle: AuthorityTrustBundle = Object.freeze({
    schema: "MJKTIX-AUTHORITY-TRUST-BUNDLE",
    version: 1,
    authorityId: input.identity.authorityId,
    manifests: Object.freeze([manifest]),
    statusUpdates: Object.freeze([statusUpdate]),
    contextUpdates: Object.freeze([contextUpdate]),
  });
  const checkpoint: AuthorityManifestCheckpoint = Object.freeze({
    schema: "MJKTIX-AUTHORITY-CHECKPOINT",
    version: 1,
    authorityId: input.identity.authorityId,
    revision: 1,
    digest: manifestDigest,
  });

  return Object.freeze({
    trustAnchor: anchor,
    trustBundle,
    checkpoint,
    roster,
    authorityContext,
    contextFingerprint: canonicalContext(input.context),
  });
}

/** Append a new signer-roster/delegation manifest revision without mutating prior records. */
export async function appendAuthorityManifest(input: {
  readonly key: MajikKey;
  readonly identity: EventAuthorityIdentity;
  readonly bundle: AuthorityTrustBundle;
  readonly rosterSigners: readonly TicketSignerIdentity[];
  readonly delegations: readonly AuthorityIssuerDelegation[];
  readonly issuedAt: string;
}): Promise<AuthorityManifestAppendArtifacts> {
  assertSigningKey(input.key);
  const previous = input.bundle.manifests.at(-1);
  if (!previous)
    throw new TypeError("Authority trust bundle has no initial manifest.");
  const issuedAt = canonicalTimestamp(input.issuedAt, "issuedAt");
  if (Date.parse(issuedAt) < Date.parse(previous.payload.issuedAt)) {
    throw new RangeError("Authority manifest timestamps must be monotonic.");
  }
  if (Date.parse(issuedAt) >= Date.parse(previous.payload.validUntil)) {
    throw new RangeError(
      "The current authority manifest has expired; bootstrap or refresh trust first.",
    );
  }

  const revision = previous.payload.revision + 1;
  const normalizedSigners = normalizeRosterSigners(
    input.identity.signer,
    input.rosterSigners,
  );
  const roster = createRoster(
    input.identity.authorityId,
    String(revision),
    issuedAt,
    previous.payload.validUntil,
    normalizedSigners,
  );
  const payload: AuthorityManifestPayload = Object.freeze({
    schema: AUTHORITY_MANIFEST_SCHEMA,
    version: AUTHORITY_MANIFEST_VERSION,
    authorityId: input.identity.authorityId,
    revision,
    previousDigest: digestSignedAuthorityManifest(previous),
    issuedAt,
    validUntil: previous.payload.validUntil,
    signer: input.identity.signer,
    authority: input.identity.publicIdentity,
    roster,
    issuerDelegations: Object.freeze(
      input.delegations.map((entry) =>
        Object.freeze({
          issuerId: entry.issuerId,
          signerId: entry.signerId,
          scopes: Object.freeze([...entry.scopes]),
          notBefore: entry.notBefore,
          expiresAt: entry.expiresAt,
        }),
      ),
    ),
    metadataOrigins: Object.freeze([...previous.payload.metadataOrigins]),
    policy: Object.freeze({ ...previous.payload.policy }),
  });
  const manifest = await signAuthorityManifest(
    payload,
    createAuthorityRecordSigner(input.key, input.identity.signer),
  );
  return appendManifestArtifacts(input.bundle, manifest, roster);
}

/** Sign one new context revision and append it to the portable trust bundle. */
export async function appendAuthorityContextUpdate(input: {
  readonly key: MajikKey;
  readonly identity: EventAuthorityIdentity;
  readonly bundle: AuthorityTrustBundle;
  readonly context: EventAuthorityContextState;
  readonly issuedAt: string;
  readonly validUntil: string;
}): Promise<{
  readonly update: SignedAuthorityContextUpdate;
  readonly authorityContext: AuthorityContextReference;
  readonly trustBundle: AuthorityTrustBundle;
  readonly contextFingerprint: string;
}> {
  assertSigningKey(input.key);
  const issuedAt = canonicalTimestamp(input.issuedAt, "issuedAt");
  const validUntil = canonicalTimestamp(input.validUntil, "validUntil");
  if (Date.parse(validUntil) <= Date.parse(issuedAt))
    throw new RangeError("Context validUntil must be later than issuedAt.");
  const previous = input.bundle.contextUpdates
    .filter(
      (entry) =>
        entry.payload.profile.id === "event-entry" &&
        entry.payload.profile.version === 1,
    )
    .at(-1);
  const revision = (previous?.payload.revision ?? 0) + 1;
  if (
    previous &&
    Date.parse(issuedAt) < Date.parse(previous.payload.issuedAt)
  ) {
    throw new RangeError("Authority context timestamps must be monotonic.");
  }
  const payload: AuthorityContextUpdatePayload = Object.freeze({
    schema: AUTHORITY_CONTEXT_UPDATE_SCHEMA,
    version: 1,
    authorityId: input.identity.authorityId,
    profile: Object.freeze({ id: "event-entry", version: 1 }),
    revision,
    ...(previous === undefined
      ? {}
      : { previousDigest: digestSignedAuthorityContextUpdate(previous) }),
    issuedAt,
    effectiveAt: issuedAt,
    validUntil,
    signer: input.identity.signer,
    state: input.context.state,
    payload: input.context.payload,
  });
  const update = await signAuthorityContextUpdate(
    payload,
    createAuthorityRecordSigner(input.key, input.identity.signer),
  );
  const authorityContext: AuthorityContextReference = Object.freeze({
    authorityId: input.identity.authorityId,
    profile: Object.freeze({ id: "event-entry", version: 1 }),
    revision,
    digest: digestSignedAuthorityContextUpdate(update),
  });
  const trustBundle: AuthorityTrustBundle = Object.freeze({
    ...input.bundle,
    contextUpdates: Object.freeze([...input.bundle.contextUpdates, update]),
  });
  return Object.freeze({
    update,
    authorityContext,
    trustBundle,
    contextFingerprint: canonicalContext(input.context),
  });
}

/** Construct the dual-control transition and the subsequent new-key activation manifest. */
export async function rotateAuthorityRecords(input: {
  readonly oldKey: MajikKey;
  readonly oldIdentity: EventAuthorityIdentity;
  readonly newKey: MajikKey;
  readonly newIdentity: EventAuthorityIdentity;
  readonly bundle: AuthorityTrustBundle;
  readonly roster: AuthoritySignerRosterSnapshot;
  readonly context: EventAuthorityContextState;
  readonly effectiveAt: string;
}): Promise<{
  readonly transition: AuthorityKeyTransition;
  readonly manifest: SignedAuthorityManifest;
  readonly roster: AuthoritySignerRosterSnapshot;
  readonly trustBundle: AuthorityTrustBundle;
  readonly checkpoint: AuthorityManifestCheckpoint;
  readonly authorityContext: AuthorityContextReference;
  readonly contextFingerprint: string;
}> {
  assertSigningKey(input.oldKey);
  assertSigningKey(input.newKey);
  const effectiveAt = canonicalTimestamp(input.effectiveAt, "effectiveAt");
  const now = Date.now();
  if (Date.parse(effectiveAt) > now)
    throw new RangeError(
      "Authority key rotation must be immediate; effectiveAt cannot be future-dated.",
    );
  if (input.oldIdentity.authorityId !== input.newIdentity.authorityId) {
    throw new TypeError("Authority key rotation cannot change AuthorityId.");
  }
  if (input.oldIdentity.keyFingerprint === input.newIdentity.keyFingerprint) {
    throw new TypeError(
      "Authority key rotation requires a genuinely distinct MajikKey fingerprint.",
    );
  }

  const latestManifest = input.bundle.manifests.at(-1);
  if (!latestManifest)
    throw new TypeError("Authority trust bundle has no initial manifest.");
  if (Date.parse(effectiveAt) < Date.parse(latestManifest.payload.issuedAt)) {
    throw new RangeError(
      "Key transition effectiveAt must not precede the latest authority manifest.",
    );
  }
  if (
    Date.parse(effectiveAt) >= Date.parse(latestManifest.payload.validUntil)
  ) {
    throw new RangeError(
      "Key transition must occur before the current manifest expires.",
    );
  }
  const latestContext = input.bundle.contextUpdates
    .filter(
      (entry) =>
        entry.payload.profile.id === "event-entry" &&
        entry.payload.profile.version === 1,
    )
    .at(-1);
  if (
    latestContext &&
    Date.parse(effectiveAt) < Date.parse(latestContext.payload.issuedAt)
  ) {
    throw new RangeError(
      "Key transition effectiveAt must not precede the latest event context.",
    );
  }

  const transitionRevision = latestManifest.payload.revision + 1;
  const newRecordSigner = createAuthorityRecordSigner(
    input.newKey,
    input.newIdentity.signer,
  );
  const transition = await createAuthorityKeyTransition({
    authorityId: input.oldIdentity.authorityId,
    nextSigner: newRecordSigner,
    nextAuthority: input.newIdentity.publicIdentity,
    effectiveAt,
    manifestIssuedAt: effectiveAt,
    // MajikTicket 1.0.0 verifies this proof against the transition manifest's
    // revision, so pass the revision that carries the transition record.
    previousManifestRevision: transitionRevision,
  });

  const allSigners = normalizeRosterSigners(input.oldIdentity.signer, [
    ...input.roster.signers.filter(
      (entry) => entry.signerId !== input.oldIdentity.signerId,
    ),
    input.newIdentity.signer,
  ]);
  const transitionRoster = createRoster(
    input.oldIdentity.authorityId,
    String(transitionRevision),
    effectiveAt,
    latestManifest.payload.validUntil,
    allSigners,
  );
  const transitionPayload: AuthorityManifestPayload = Object.freeze({
    schema: AUTHORITY_MANIFEST_SCHEMA,
    version: AUTHORITY_MANIFEST_VERSION,
    authorityId: input.oldIdentity.authorityId,
    revision: transitionRevision,
    previousDigest: digestSignedAuthorityManifest(latestManifest),
    issuedAt: effectiveAt,
    validUntil: latestManifest.payload.validUntil,
    signer: input.oldIdentity.signer,
    authority: input.oldIdentity.publicIdentity,
    roster: transitionRoster,
    issuerDelegations: latestManifest.payload.issuerDelegations,
    metadataOrigins: latestManifest.payload.metadataOrigins,
    policy: latestManifest.payload.policy,
    keyTransition: transition,
  });
  const transitionManifest = await signAuthorityManifest(
    transitionPayload,
    createAuthorityRecordSigner(input.oldKey, input.oldIdentity.signer),
  );

  const activationRevision = transitionRevision + 1;
  const activationRoster = createRoster(
    input.newIdentity.authorityId,
    String(activationRevision),
    effectiveAt,
    latestManifest.payload.validUntil,
    allSigners,
  );
  const activationPayload: AuthorityManifestPayload = Object.freeze({
    schema: AUTHORITY_MANIFEST_SCHEMA,
    version: AUTHORITY_MANIFEST_VERSION,
    authorityId: input.newIdentity.authorityId,
    revision: activationRevision,
    previousDigest: digestSignedAuthorityManifest(transitionManifest),
    issuedAt: effectiveAt,
    validUntil: latestManifest.payload.validUntil,
    signer: input.newIdentity.signer,
    authority: input.newIdentity.publicIdentity,
    roster: activationRoster,
    issuerDelegations: latestManifest.payload.issuerDelegations,
    metadataOrigins: latestManifest.payload.metadataOrigins,
    policy: latestManifest.payload.policy,
  });
  const activationManifest = await signAuthorityManifest(
    activationPayload,
    newRecordSigner,
  );

  const manifestBundle: AuthorityTrustBundle = Object.freeze({
    ...input.bundle,
    manifests: Object.freeze([
      ...input.bundle.manifests,
      transitionManifest,
      activationManifest,
    ]),
  });
  const contextArtifacts = await appendAuthorityContextUpdate({
    key: input.newKey,
    identity: input.newIdentity,
    bundle: manifestBundle,
    context: input.context,
    issuedAt: effectiveAt,
    validUntil: latestManifest.payload.validUntil,
  });
  const checkpoint: AuthorityManifestCheckpoint = Object.freeze({
    schema: "MJKTIX-AUTHORITY-CHECKPOINT",
    version: 1,
    authorityId: input.newIdentity.authorityId,
    revision: activationRevision,
    digest: digestSignedAuthorityManifest(activationManifest),
  });

  return Object.freeze({
    transition,
    manifest: activationManifest,
    roster: activationRoster,
    trustBundle: contextArtifacts.trustBundle,
    checkpoint,
    authorityContext: contextArtifacts.authorityContext,
    contextFingerprint: contextArtifacts.contextFingerprint,
  });
}

function appendManifestArtifacts(
  bundle: AuthorityTrustBundle,
  manifest: SignedAuthorityManifest,
  roster: AuthoritySignerRosterSnapshot,
): AuthorityManifestAppendArtifacts {
  const trustBundle: AuthorityTrustBundle = Object.freeze({
    ...bundle,
    manifests: Object.freeze([...bundle.manifests, manifest]),
  });
  const checkpoint: AuthorityManifestCheckpoint = Object.freeze({
    schema: "MJKTIX-AUTHORITY-CHECKPOINT",
    version: 1,
    authorityId: manifest.payload.authorityId,
    revision: manifest.payload.revision,
    digest: digestSignedAuthorityManifest(manifest),
  });
  return Object.freeze({ manifest, roster, trustBundle, checkpoint });
}

function normalizeDelegations(input: readonly EventIssuerDelegationInput[]): {
  readonly delegations: readonly AuthorityIssuerDelegation[];
  readonly issuerSigners: readonly TicketSignerIdentity[];
} {
  if (!Array.isArray(input) || input.length > 1024) {
    throw new RangeError("Issuer delegations must be a bounded array.");
  }
  const seenIssuers = new Set<string>();
  const seenSigners = new Set<string>();
  const seenFingerprints = new Set<string>();
  const delegations: AuthorityIssuerDelegation[] = [];
  const issuerSigners: TicketSignerIdentity[] = [];
  for (const entry of input) {
    if (!entry || typeof entry !== "object" || !entry.signer) {
      throw new TypeError(
        "Each issuer delegation must include its public signer descriptor.",
      );
    }
    const issuerId = parseIssuerId(entry.issuerId);
    const signerId = parseSignerId(entry.signerId);
    const signer = cloneSigner(entry.signer);
    if (
      signer.role !== "issuer" ||
      signer.principalId !== issuerId ||
      signer.signerId !== signerId
    ) {
      throw new TypeError(
        "Delegation signer must have issuer role and exactly match issuerId/signerId.",
      );
    }
    if (
      !Array.isArray(entry.scopes) ||
      !entry.scopes.includes(TICKET_ISSUANCE_SCOPE)
    ) {
      throw new TypeError(
        "Issuer delegation must explicitly include ticket.issue scope.",
      );
    }
    if (
      seenIssuers.has(issuerId) ||
      seenSigners.has(signerId) ||
      seenFingerprints.has(signer.publicKeyFingerprint)
    ) {
      throw new TypeError(
        "Issuer principals, signer IDs and key fingerprints must be unique in one authority roster.",
      );
    }
    const notBefore = canonicalTimestamp(
      entry.notBefore,
      "delegation.notBefore",
    );
    const expiresAt = canonicalTimestamp(
      entry.expiresAt,
      "delegation.expiresAt",
    );
    if (Date.parse(expiresAt) <= Date.parse(notBefore)) {
      throw new RangeError(
        "Issuer delegation expiresAt must be later than notBefore.",
      );
    }
    if (
      signer.notBefore !== undefined &&
      Date.parse(notBefore) <
        Date.parse(canonicalTimestamp(signer.notBefore, "signer.notBefore"))
    ) {
      throw new RangeError(
        "Issuer delegation cannot begin before the signer key is active.",
      );
    }
    if (
      signer.expiresAt !== undefined &&
      Date.parse(expiresAt) >
        Date.parse(canonicalTimestamp(signer.expiresAt, "signer.expiresAt"))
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
    const scopes = [...entry.scopes];
    if (
      scopes.length === 0 ||
      scopes.length > 64 ||
      new Set(scopes).size !== scopes.length ||
      scopes.some(
        (scope) =>
          typeof scope !== "string" ||
          scope.trim() !== scope ||
          scope.length === 0 ||
          scope.length > 128,
      )
    ) {
      throw new TypeError(
        "Issuer delegation scopes must be unique bounded strings.",
      );
    }
    delegations.push(
      Object.freeze({
        issuerId,
        signerId,
        scopes: Object.freeze(scopes),
        notBefore,
        expiresAt,
      }),
    );
    issuerSigners.push(signer);
    seenIssuers.add(issuerId);
    seenSigners.add(signerId);
    seenFingerprints.add(signer.publicKeyFingerprint);
  }
  return Object.freeze({
    delegations: Object.freeze(delegations),
    issuerSigners: Object.freeze(issuerSigners),
  });
}

function normalizeRosterSigners(
  authoritySigner: TicketSignerIdentity,
  otherSigners: readonly TicketSignerIdentity[],
): readonly TicketSignerIdentity[] {
  const signers = [
    cloneSigner(authoritySigner),
    ...otherSigners.map(cloneSigner),
  ];
  const signerIds = new Set<string>();
  const keyIds = new Set<string>();
  const fingerprints = new Set<string>();
  for (const signer of signers) {
    if (
      signerIds.has(signer.signerId) ||
      keyIds.has(signer.keyId) ||
      fingerprints.has(signer.publicKeyFingerprint)
    ) {
      throw new TypeError(
        "Authority and issuer roster members must use distinct signer IDs, key IDs and MajikKey fingerprints.",
      );
    }
    signerIds.add(signer.signerId);
    keyIds.add(signer.keyId);
    fingerprints.add(signer.publicKeyFingerprint);
  }
  if (signers.length > 256)
    throw new RangeError(
      "Authority signer roster exceeds MajikTicket's V1 limit.",
    );
  return Object.freeze(signers);
}

function createRoster(
  authorityId: EventAuthorityIdentity["authorityId"],
  version: string,
  issuedAt: string,
  expiresAt: string | undefined,
  signers: readonly TicketSignerIdentity[],
): AuthoritySignerRosterSnapshot {
  const unsigned = {
    authorityId,
    version,
    issuedAt,
    ...(expiresAt === undefined ? {} : { expiresAt }),
    signers: Object.freeze(signers.map(cloneSigner)),
    groups: Object.freeze([]),
  };
  return Object.freeze({
    ...unsigned,
    digest: createAuthoritySignerRosterDigest(unsigned),
  });
}

function cloneSigner(signer: TicketSignerIdentity): TicketSignerIdentity {
  if (!signer || typeof signer !== "object")
    throw new TypeError("Signer descriptor must be an object.");
  return Object.freeze({
    signerId: signer.signerId,
    role: signer.role,
    keyId: signer.keyId,
    publicKeyFingerprint: signer.publicKeyFingerprint,
    algorithmCapabilities: Object.freeze([...signer.algorithmCapabilities]),
    verificationKeys: Object.freeze(
      signer.verificationKeys.map((entry) =>
        Object.freeze({
          id: entry.id,
          publicKey: entry.publicKey,
        }),
      ),
    ),
    ...(signer.principalId === undefined
      ? {}
      : { principalId: signer.principalId }),
    ...(signer.notBefore === undefined ? {} : { notBefore: signer.notBefore }),
    ...(signer.expiresAt === undefined ? {} : { expiresAt: signer.expiresAt }),
    ...(signer.scopes === undefined
      ? {}
      : { scopes: Object.freeze([...signer.scopes]) }),
  });
}

function canonicalTimestamp(value: string, field: string): string {
  if (typeof value !== "string")
    throw new TypeError(field + " must be a canonical UTC timestamp.");
  const milliseconds = Date.parse(value);
  if (
    !Number.isFinite(milliseconds) ||
    new Date(milliseconds).toISOString() !== value
  ) {
    throw new TypeError(
      field +
        " must be a canonical UTC ISO 8601 timestamp with millisecond precision.",
    );
  }
  return value;
}

function assertSigningKey(key: MajikKey): void {
  if (!(key instanceof MajikKey) || !key.isCoreComplete || !key.isUnlocked) {
    throw new TypeError(
      "Authority record signing requires an unlocked, core-complete MajikKey.",
    );
  }
}

function canonicalContext(context: EventAuthorityContextState): string {
  return JSON.stringify({
    state: context.state,
    payload: sortJson(context.payload),
  });
}

function sortJson(
  value: import("@majikah/majik-ticket").TicketJsonValue,
): import("@majikah/majik-ticket").TicketJsonValue {
  if (Array.isArray(value)) return value.map(sortJson);
  if (value !== null && typeof value === "object") {
    const result: Record<
      string,
      import("@majikah/majik-ticket").TicketJsonValue
    > = {};
    const record = value as {
      readonly [key: string]: import("@majikah/majik-ticket").TicketJsonValue;
    };
    for (const key of Object.keys(record).sort())
      result[key] = sortJson(record[key]!);
    return result;
  }
  return value;
}
