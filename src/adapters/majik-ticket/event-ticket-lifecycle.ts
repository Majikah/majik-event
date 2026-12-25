import {
  MajikTicket,
  MajikTicketIssuanceCoordinator,
  MajikTicketIssuer,
  MajikTicketRedeemer,
  MajikTicketVerificationService,
  MajikTicketVerifier,
  TICKET_ISSUANCE_SCOPE,
  parseEventId,
  parseVerifierId,
  type AuthorityManifestCheckpoint,
  type AuthorityTrustAnchor,
  type AuthorityTrustBundle,
  type ClockProvider,
  type EventAttendanceDraftInput,
  type EventId,
  FinalizedTicket,
  type FinalizedTicketData,
  type HolderSignerResolver,
  type MajikKeySignerBinding,
  type MajikTicketDocument,
  type PendingTicket,
  type RedemptionResult,
  type RedemptionStore,
  type SignerId,
  type TicketAuthorityIdentity,
  type TicketProfileRegistry,
  type TicketRedemptionAttempt,
  type TicketRedemptionReceiptSigner,
  type TicketVerificationResult,
  type ValidTicketVerificationResult,
  type VerifierId,
} from "@majikah/majik-ticket";
import type { MajikEvent } from "../../core/domain/event/majik-event.js";
import type {
  EventMetadataExtension,
  EventTicketMetadata,
} from "../../core/domain/metadata/event-metadata.js";
import type { EventTicketDraftInput } from "../../core/domain/ticketing/event-ticket-issue-input.js";

const EVENT_TICKET_FACTORY_TOKEN: unique symbol = Symbol("event-ticket-factory");
import { createEventTicketTrustService } from "./event-ticket-trust.js";
import { EventTicketEligibilityEvaluator } from "./event-ticket-eligibility.js";

export interface EventTicketTrustMaterial {
  /** Root authority identity provisioned out of band from tickets and bundles. */
  readonly trustAnchor: AuthorityTrustAnchor;
  /** Signed manifest, status, and event-context history supplied by the host. */
  readonly trustBundle: AuthorityTrustBundle;
  /** Monotonic manifest high-water mark stored separately from the replaceable bundle. */
  readonly checkpoint: AuthorityManifestCheckpoint;
}

export interface EventTicketVerificationOptions extends EventTicketTrustMaterial {
  /** Stable identity of this verifier/operator; not read from the ticket. */
  readonly verifierId: string | VerifierId;
  /** Optional independently provisioned holder-key resolver for bound-holder tickets. */
  readonly holderSignerResolver?: HolderSignerResolver;
  readonly clock?: ClockProvider;
  readonly profiles?: TicketProfileRegistry;
  readonly clockSkewToleranceMs?: number;
}

/** Options for a scanner-side service that verifies and redeems event tickets. */
export interface EventTicketAdmissionOptions extends EventTicketVerificationOptions {
  /** Application-owned atomic store for ticket-wide redemption. */
  readonly redemptionStore: RedemptionStore;
  /** Independent operator key used to sign redemption receipts. */
  readonly receiptSigner: TicketRedemptionReceiptSigner;
}

/**
 * Independently supplied scan facts. expectedEventId must come from the
 * scanner's configured event/venue, never from the presented ticket.
 * Date-based access requires calendarDate; session-based access requires
 * sessionId. A configured event gate requires gateId.
 */
export interface EventTicketVerificationContext {
  readonly expectedEventId: EventId;
  readonly calendarDate?: string;
  readonly sessionId?: string;
  readonly gateId?: string;
  readonly holderPublicKeyFingerprint?: TicketAuthorityIdentity["publicKeyFingerprint"];
}

export interface EventTicketLifecycleOptions extends EventTicketTrustMaterial {
  /**
   * Issuer/staff/holder bindings. The event authority signer is added privately
   * by EventAuthority and cannot be supplied or replaced here.
   */
  readonly signerBindings: readonly MajikKeySignerBinding[];
  /** Atomic application-owned store. It must persist the receipt in the same commit as consumption. */
  readonly redemptionStore: RedemptionStore;
  /** Separate operator key used to sign redemption receipts. */
  readonly receiptSigner: TicketRedemptionReceiptSigner;
  readonly verifierId: string | VerifierId;
  readonly clock?: ClockProvider;
  readonly profiles?: TicketProfileRegistry;
  readonly clockSkewToleranceMs?: number;
}

/** Public scanner-side verifier that needs no event private key or issuer key. */
export class EventTicketVerifier {
  readonly #ticket: MajikTicket;
  readonly verifierId: VerifierId;

  /** Internal construction is restricted to the authenticated factory path. */
  constructor(
    token: typeof EVENT_TICKET_FACTORY_TOKEN,
    ticket: MajikTicket,
    verifierId: VerifierId,
  ) {
    if (token !== EVENT_TICKET_FACTORY_TOKEN) {
      throw new TypeError(
        "Construct EventTicketVerifier through its factory.",
      );
    }
    this.#ticket = ticket;
    this.verifierId = verifierId;
    eventTicketVerifierTokens.set(this, Object.freeze({}));
  }

  /** Parsing is not signature verification or admission authorization. */
  parse(input: Uint8Array | ArrayBuffer): Promise<MajikTicketDocument> {
    return this.#ticket.parse(input);
  }

  /**
   * Verify a parsed ticket or MJKTIX bytes. An independent event/date/session
   * context is mandatory; cryptographic validity alone is not admission.
   */
  async verify(
    input: MajikTicketDocument | Uint8Array | ArrayBuffer,
    context: EventTicketVerificationContext,
  ): Promise<TicketVerificationResult> {
    const document = isBinary(input) ? await this.#ticket.parse(input) : input;
    const scanContext = parseScanContext(context);
    const result = await this.#ticket.verifier.verify(document, {
      verifierId: this.verifierId,
      profileContext: scanContext.profileContext,
      ...(scanContext.holderPublicKeyFingerprint === undefined
        ? {}
        : {
            holderPublicKeyFingerprint: scanContext.holderPublicKeyFingerprint,
          }),
    });
    return registerVerifiedResult(result, eventTicketVerifierTokens.get(this)!);
  }
}

/**
 * Scanner-side verification and atomic redemption service. It requires only
 * out-of-band public trust, an application store, and a receipt signer; it
 * never receives the event authority or issuer private keys.
 */
export class EventTicketAdmissionService {
  readonly #ticket: MajikTicket;
  readonly #redeemer: MajikTicketRedeemer;
  readonly #profiles: TicketProfileRegistry | undefined;
  readonly #verificationToken: object = Object.freeze({});
  readonly authorityId: string;
  readonly verifierId: VerifierId;

  /** Internal construction is restricted to the authenticated factory path. */
  constructor(
    token: typeof EVENT_TICKET_FACTORY_TOKEN,
    ticket: MajikTicket,
    redeemer: MajikTicketRedeemer,
    authorityId: string,
    verifierId: VerifierId,
    profiles?: TicketProfileRegistry,
  ) {
    if (token !== EVENT_TICKET_FACTORY_TOKEN) {
      throw new TypeError(
        "Construct EventTicketAdmissionService through its factory.",
      );
    }
    this.#ticket = ticket;
    this.#redeemer = redeemer;
    this.#profiles = profiles;
    this.authorityId = authorityId;
    this.verifierId = verifierId;
  }

  /** Parse MJKTIX bytes; parsing alone never establishes trust or eligibility. */
  parse(input: Uint8Array | ArrayBuffer): Promise<MajikTicketDocument> {
    return this.#ticket.parse(input);
  }

  /** Independently verify a ticket for this verifier's scan context. */
  async verify(
    input: MajikTicketDocument | Uint8Array | ArrayBuffer,
    context: EventTicketVerificationContext,
  ): Promise<TicketVerificationResult> {
    const document = isBinary(input) ? await this.#ticket.parse(input) : input;
    const scanContext = parseScanContext(context);
    const result = await this.#ticket.verifier.verify(document, {
      verifierId: this.verifierId,
      profileContext: scanContext.profileContext,
      ...(scanContext.holderPublicKeyFingerprint === undefined
        ? {}
        : {
            holderPublicKeyFingerprint: scanContext.holderPublicKeyFingerprint,
          }),
    });
    return registerVerifiedResult(result, this.#verificationToken);
  }

  /** Create an attempt once, persist it in the host workflow, and reuse it for exact retries. */
  createRedemptionAttempt(): TicketRedemptionAttempt {
    return this.#redeemer.createAttempt();
  }

  /**
   * Redeem a parsed event ticket using a valid result issued by this adapter's
   * verifier. Keep the same result and attempt for exact idempotent retries.
   */
  async redeem(
    ticket: MajikTicketDocument,
    verification: TicketVerificationResult,
    attempt?: TicketRedemptionAttempt,
  ): Promise<RedemptionResult> {
    if (
      ticket.authorityId !== this.authorityId ||
      ticket.profile.id !== "event-entry"
    ) {
      throw new TypeError(
        "Redemption accepts only event-entry documents for this authority.",
      );
    }
    const trustedVerification = requireIssuedVerification(
      verification,
      this.#verificationToken,
    );
    const finalized = toFinalizedTicket(ticket, this.#profiles);
    return this.#redeemer.redeem(
      finalized,
      trustedVerification,
      this.verifierId,
      attempt,
    );
  }
}

/**
 * Composes the event-entry@1 lifecycle while delegating ticket protocol,
 * proof collection, signature verification, and atomic consumption to
 * MajikTicket's pinned public services.
 */
export class EventTicketLifecycle<
  TCustom extends EventMetadataExtension = Record<never, never>,
> {
  readonly #event: MajikEvent<TCustom>;
  readonly #ticket: MajikTicket;
  readonly #verifier: EventTicketVerifier;
  readonly #redeemer: MajikTicketRedeemer;
  readonly #profiles: TicketProfileRegistry | undefined;
  readonly verifierId: VerifierId;

  /** Internal construction is restricted to the authenticated factory path. */
  constructor(
    token: typeof EVENT_TICKET_FACTORY_TOKEN,
    event: MajikEvent<TCustom>,
    ticket: MajikTicket,
    redeemer: MajikTicketRedeemer,
    verifierId: VerifierId,
    profiles?: TicketProfileRegistry,
  ) {
    if (token !== EVENT_TICKET_FACTORY_TOKEN) {
      throw new TypeError(
        "Construct EventTicketLifecycle through its factory.",
      );
    }
    this.#event = event;
    this.#ticket = ticket;
    this.#redeemer = redeemer;
    this.#profiles = profiles;
    this.verifierId = verifierId;
    this.#verifier = new EventTicketVerifier(
      EVENT_TICKET_FACTORY_TOKEN,
      ticket,
      verifierId,
    );
  }

  /**
   * Map event-owned claims and select MajikTicket's attendance helper. The
   * helper supplies the signed attendanceMode itself, so profileData passed
   * to the shortcut never contains a caller-controlled attendanceMode.
   */
  issue(
    input: Parameters<MajikEvent<TCustom>["issueTicket"]>[1],
  ): Promise<PendingTicket> {
    const draft = this.#event.toTicketDraftInput(input);
    return issueEventAttendanceDraft(this.#ticket, draft);
  }

  /** Collect an authorized staff or bound-holder proof when the policy requires it. */
  collectSignature(
    pending: PendingTicket,
    signerId: SignerId,
  ): Promise<PendingTicket> {
    return this.#ticket.issuer.collectSignature(pending, signerId);
  }

  /** Revalidate current trust, verify proofs, and finalize the immutable ticket. */
  finalize(pending: PendingTicket): Promise<FinalizedTicket> {
    return this.#ticket.issuer.finalize(pending);
  }

  /** Serialize a finalized ticket with MajikTicket's canonical MJKTIX V1 container. */
  serialize(ticket: FinalizedTicket): Promise<Uint8Array> {
    return this.#ticket.serialize(ticket);
  }

  /** Parse bytes only. Call verify() before trusting the document or admitting a holder. */
  parse(input: Uint8Array | ArrayBuffer): Promise<MajikTicketDocument> {
    return this.#verifier.parse(input);
  }

  /** Verify against independently supplied scanner event/date/session context. */
  verify(
    input: MajikTicketDocument | Uint8Array | ArrayBuffer,
    context: EventTicketVerificationContext,
  ): Promise<TicketVerificationResult> {
    return this.#verifier.verify(input, context);
  }

  /**
   * Create a stable attempt before redemption. Persist and reuse this exact
   * value after uncertain responses; never create a new attempt for a retry.
   */
  createRedemptionAttempt(): TicketRedemptionAttempt {
    return this.#redeemer.createAttempt();
  }

  /**
   * Redeem a parsed event ticket using a valid result issued by this lifecycle's
   * verifier. Keep the same result and attempt for exact idempotent retries.
   */
  async redeem(
    ticket: MajikTicketDocument,
    verification: TicketVerificationResult,
    attempt?: TicketRedemptionAttempt,
  ): Promise<RedemptionResult> {
    if (
      ticket.authorityId !== this.#event.authorityId ||
      ticket.profile.id !== "event-entry"
    ) {
      throw new TypeError(
        "Redemption accepts only event-entry documents for this event authority.",
      );
    }
    const verifierToken = eventTicketVerifierTokens.get(this.#verifier);
    if (!verifierToken) {
      throw new TypeError(
        "This lifecycle has no registered verifier identity.",
      );
    }
    const trustedVerification = requireIssuedVerification(
      verification,
      verifierToken,
    );
    const finalized = toFinalizedTicket(ticket, this.#profiles);
    return this.#redeemer.redeem(
      finalized,
      trustedVerification,
      this.verifierId,
      attempt,
    );
  }
}

/**
 * Route a validated event-entry draft through MajikTicket's attendance helper.
 * This internal seam allows helper selection to be tested without bypassing
 * the authenticated lifecycle factory.
 *
 * @internal
 */
export function issueEventAttendanceDraft<
  TCustom extends EventMetadataExtension = Record<never, never>,
>(
  ticket: MajikTicket,
  draft: EventTicketDraftInput<TCustom>,
): Promise<PendingTicket> {
  const entitlementData = draft.profileData;
  if (
    entitlementData.attendanceMode === undefined ||
    entitlementData.access === undefined ||
    entitlementData.partySize === undefined
  ) {
    throw new TypeError(
      "Event attendance helpers require complete event-entry attendance, access, and party-size entitlements.",
    );
  }
  const { attendanceMode, ...profileData } = entitlementData;
  const attendanceDraft: EventAttendanceDraftInput<
    EventTicketMetadata<TCustom>
  > = {
    ...draft,
    profileData,
  };

  switch (attendanceMode) {
    case "in-person":
      return ticket.issueInPersonEvent(attendanceDraft);
    case "online":
      return ticket.issueOnlineEvent(attendanceDraft);
    case "hybrid":
      return ticket.issueHybridEvent(attendanceDraft);
    default:
      throw new TypeError("Unsupported event attendance mode.");
  }
}

/**
 * Create a scanner-side verifier using only independently provisioned public
 * trust material. It does not need an unlocked event authority or issuer key.
 */
export async function createEventTicketVerifier(
  options: EventTicketVerificationOptions,
): Promise<EventTicketVerifier> {
  const verifierId = parseVerifierId(options.verifierId);
  const trustService = createEventTicketTrustService({
    anchor: options.trustAnchor,
    bundle: options.trustBundle,
    checkpoint: options.checkpoint,
    ...(options.clock === undefined ? {} : { clock: options.clock }),
  });
  const authenticated = await trustService.verifyBundle();
  if (authenticated.status !== "authenticated") {
    throw new TypeError(
      "Event ticket verification requires an authenticated, current trust bundle: " +
        authenticated.reason,
    );
  }
  const verificationService = new MajikTicketVerificationService({
    trustResolver: trustService,
    rosterResolver: trustService,
    statusResolver: trustService,
    authorityContextResolver: trustService,
    ...(options.holderSignerResolver === undefined
      ? {}
      : { holderSignerResolver: options.holderSignerResolver }),
    eligibilityEvaluator: new EventTicketEligibilityEvaluator(),
    ...(options.clock === undefined ? {} : { clock: options.clock }),
    ...(options.profiles === undefined ? {} : { profiles: options.profiles }),
    ...(options.clockSkewToleranceMs === undefined
      ? {}
      : { clockSkewToleranceMs: options.clockSkewToleranceMs }),
  });
  const ticket = new MajikTicket({
    ...(options.profiles === undefined ? {} : { profiles: options.profiles }),
    verifier: new MajikTicketVerifier(verificationService),
  });
  return new EventTicketVerifier(
    EVENT_TICKET_FACTORY_TOKEN,
    ticket,
    verifierId,
  );
}

/**
 * Create a portable scanner-side admission service. Its trust root and
 * rollback checkpoint must be provisioned independently, and its redemption
 * store must provide the deployment's required atomicity.
 */
export async function createEventTicketAdmissionService(
  options: EventTicketAdmissionOptions,
): Promise<EventTicketAdmissionService> {
  const verifierId = parseVerifierId(options.verifierId);
  const trustService = createEventTicketTrustService({
    anchor: options.trustAnchor,
    bundle: options.trustBundle,
    checkpoint: options.checkpoint,
    ...(options.clock === undefined ? {} : { clock: options.clock }),
  });
  const authenticated = await trustService.verifyBundle();
  if (authenticated.status !== "authenticated") {
    throw new TypeError(
      "Event ticket admission requires an authenticated, current trust bundle: " +
        authenticated.reason,
    );
  }
  if (!options.redemptionStore || !options.receiptSigner) {
    throw new TypeError(
      "An atomic redemption store and independent receipt signer are required.",
    );
  }
  assertReceiptSignerIsIndependent(
    options.receiptSigner,
    authenticated.activeSigner.signerId,
    authenticated.manifest.authority.keyId,
    authenticated.manifest.authority.publicKeyFingerprint,
    authenticated.roster.signers,
  );
  const verificationService = new MajikTicketVerificationService({
    trustResolver: trustService,
    rosterResolver: trustService,
    statusResolver: trustService,
    authorityContextResolver: trustService,
    ...(options.holderSignerResolver === undefined
      ? {}
      : { holderSignerResolver: options.holderSignerResolver }),
    eligibilityEvaluator: new EventTicketEligibilityEvaluator(),
    ...(options.clock === undefined ? {} : { clock: options.clock }),
    ...(options.profiles === undefined ? {} : { profiles: options.profiles }),
    ...(options.clockSkewToleranceMs === undefined
      ? {}
      : { clockSkewToleranceMs: options.clockSkewToleranceMs }),
  });
  const redeemer = new MajikTicketRedeemer({
    store: options.redemptionStore,
    receiptSigner: options.receiptSigner,
    ...(options.clock === undefined ? {} : { clock: options.clock }),
    ...(options.profiles === undefined ? {} : { profiles: options.profiles }),
  });
  const ticket = new MajikTicket({
    ...(options.profiles === undefined ? {} : { profiles: options.profiles }),
    verifier: new MajikTicketVerifier(verificationService),
    redeemer,
  });
  return new EventTicketAdmissionService(
    EVENT_TICKET_FACTORY_TOKEN,
    ticket,
    redeemer,
    authenticated.authorityId,
    verifierId,
    options.profiles,
  );
}

/**
 * Build a complete issuer/verifier/redeemer composition for one event.
 * The event authority key must be unlocked. Every supplied signer must
 * already exist in the current authenticated roster; at least one separate,
 * delegated issuer signer is mandatory.
 */
export async function createEventTicketLifecycle<
  TCustom extends EventMetadataExtension = Record<never, never>,
>(
  event: MajikEvent<TCustom>,
  options: EventTicketLifecycleOptions,
): Promise<EventTicketLifecycle<TCustom>> {
  if (event.authority.state.lockState !== "unlocked") {
    throw new TypeError(
      "Unlock the event authority before configuring ticket issuance.",
    );
  }
  if (event.authorityId !== options.trustAnchor.authorityId) {
    throw new TypeError(
      "The out-of-band trust anchor does not belong to this event authority.",
    );
  }
  if (
    !Array.isArray(options.signerBindings) ||
    !options.signerBindings.some((binding) => binding.role === "issuer")
  ) {
    throw new TypeError(
      "At least one separate issuer signer binding is required.",
    );
  }
  if (!options.redemptionStore || !options.receiptSigner) {
    throw new TypeError(
      "An atomic redemption store and independent receipt signer are required.",
    );
  }

  const verifierId = parseVerifierId(options.verifierId);
  const trustService = createEventTicketTrustService({
    anchor: options.trustAnchor,
    bundle: options.trustBundle,
    checkpoint: options.checkpoint,
    ...(options.clock === undefined ? {} : { clock: options.clock }),
  });
  const authenticated = await trustService.verifyBundle();
  if (authenticated.status !== "authenticated") {
    throw new TypeError(
      "Ticket lifecycle requires an authenticated, current authority trust bundle: " +
        authenticated.reason,
    );
  }
  if (
    authenticated.authorityId !== event.authorityId ||
    authenticated.manifest.authority.authorityId !== event.authorityId
  ) {
    throw new TypeError(
      "Authenticated authority records do not match the event identity.",
    );
  }

  const authorityState = event.authority.state;
  const currentRoster = event.authority.signerRoster;
  if (
    authorityState.manifestRevision !== authenticated.manifestRevision ||
    !currentRoster ||
    !authorityState.signerRoster ||
    currentRoster.version !== authenticated.roster.version ||
    !currentRoster.digest.equals(authenticated.roster.digest) ||
    authorityState.signerRoster.version !== authenticated.roster.version ||
    !authorityState.signerRoster.digest.equals(authenticated.roster.digest)
  ) {
    throw new TypeError(
      "The event's active authority manifest or signer roster does not match the authenticated trust bundle.",
    );
  }

  const authorityIdentity = event.authority.identity;
  const authoritySigner = authenticated.roster.signers.find(
    (signer) =>
      signer.signerId === authorityIdentity.signerId &&
      signer.role === "authority",
  );
  if (
    !authoritySigner ||
    !sameSignerIdentity(authoritySigner, authorityIdentity.signer) ||
    authenticated.activeSigner.signerId !== authorityIdentity.signerId ||
    authenticated.manifest.authority.keyId !==
      authorityIdentity.publicIdentity.keyId ||
    authenticated.manifest.authority.publicKeyFingerprint !==
      authorityIdentity.publicIdentity.publicKeyFingerprint ||
    !sameBytes(
      authenticated.manifest.authority.publicKey,
      authorityIdentity.publicIdentity.publicKey,
    )
  ) {
    throw new TypeError(
      "The event's active authority key is not the authority authenticated by its trust bundle.",
    );
  }

  event.authority.assertContextCurrent();
  const contextReference = authorityState.authorityContext;
  if (!contextReference) {
    throw new TypeError(
      "The event has no signed event-entry@1 authority context.",
    );
  }
  const contextResolution = await trustService.resolve(contextReference);
  if (contextResolution.status !== "current") {
    throw new TypeError(
      "The event's signed context is not current in the authenticated trust bundle.",
    );
  }
  const contextPayload = contextResolution.snapshot.payload as unknown;
  if (
    !isRecord(contextPayload) ||
    !isRecord(contextPayload.value) ||
    contextPayload.value.eventId !== event.eventId
  ) {
    throw new TypeError(
      "The authenticated event context does not describe this event occurrence.",
    );
  }

  const signerProvider = event.authority.createTicketSigningProvider(
    options.signerBindings,
  );
  const issuerBindings = options.signerBindings.filter(
    (binding) => binding.role === "issuer",
  );
  assertReceiptSignerIsIndependent(
    options.receiptSigner,
    authenticated.activeSigner.signerId,
    authenticated.manifest.authority.keyId,
    authenticated.manifest.authority.publicKeyFingerprint,
    authenticated.roster.signers,
  );
  if (
    options.signerBindings.some(
      (binding) =>
        binding.key.fingerprint === authorityIdentity.keyFingerprint ||
        binding.key.fingerprint ===
          options.receiptSigner.identity.keyFingerprint,
    )
  ) {
    throw new TypeError(
      "Authority, issuer/staff/holder, and redemption receipt signing keys must be distinct.",
    );
  }

  const now = options.clock?.now() ?? new Date();
  if (!(now instanceof Date) || !Number.isFinite(now.getTime())) {
    throw new TypeError("Ticket lifecycle clock returned an invalid Date.");
  }
  const authorizedAt = now.toISOString();
  for (const binding of options.signerBindings) {
    const identity = await signerProvider.resolveSigner(binding.signerId);
    if (!identity)
      throw new TypeError(
        "A configured signer could not be resolved from its MajikKey binding.",
      );
    const rosterIdentity = authenticated.roster.signers.find(
      (signer) => signer.signerId === identity.signerId,
    );
    if (!rosterIdentity || !sameSignerIdentity(rosterIdentity, identity)) {
      throw new TypeError(
        "A configured issuer/staff/holder signer is not exactly enrolled in the current authenticated roster.",
      );
    }
    const authorization = await trustService.resolveSigner(
      event.authorityId,
      identity.signerId,
      {
        version: authenticated.roster.version,
        digest: authenticated.roster.digest,
      },
      {
        role: identity.role,
        ...(identity.principalId === undefined
          ? {}
          : { principalId: identity.principalId }),
        ...(identity.role === "issuer"
          ? { requiredScope: TICKET_ISSUANCE_SCOPE, authorizedAt }
          : {}),
      },
    );
    if (authorization.status !== "trusted") {
      throw new TypeError(
        "A configured signer is not currently authorized by the signed authority roster: " +
          authorization.reason,
      );
    }
  }
  if (issuerBindings.length === 0) {
    throw new TypeError("At least one delegated issuer is required.");
  }

  const profiles = options.profiles;
  const coordinator = new MajikTicketIssuanceCoordinator({
    signerProvider,
    authorityProvider: signerProvider,
    trustResolver: trustService,
    rosterResolver: trustService,
    ...(options.clock === undefined ? {} : { clock: options.clock }),
    ...(profiles === undefined ? {} : { profiles }),
  });
  const verificationService = new MajikTicketVerificationService({
    trustResolver: trustService,
    rosterResolver: trustService,
    statusResolver: trustService,
    authorityContextResolver: trustService,
    holderSignerResolver: signerProvider,
    eligibilityEvaluator: new EventTicketEligibilityEvaluator(),
    ...(options.clock === undefined ? {} : { clock: options.clock }),
    ...(profiles === undefined ? {} : { profiles }),
    ...(options.clockSkewToleranceMs === undefined
      ? {}
      : { clockSkewToleranceMs: options.clockSkewToleranceMs }),
  });
  const redeemer = new MajikTicketRedeemer({
    store: options.redemptionStore,
    receiptSigner: options.receiptSigner,
    ...(options.clock === undefined ? {} : { clock: options.clock }),
    ...(profiles === undefined ? {} : { profiles }),
  });
  const ticket = new MajikTicket({
    ...(profiles === undefined ? {} : { profiles }),
    issuer: new MajikTicketIssuer(coordinator),
    verifier: new MajikTicketVerifier(verificationService),
    redeemer,
  });
  return new EventTicketLifecycle(
    EVENT_TICKET_FACTORY_TOKEN,
    event,
    ticket,
    redeemer,
    verifierId,
    profiles,
  );
}

interface ParsedEventTicketScanContext {
  readonly profileContext: Readonly<Record<string, unknown>>;
  readonly holderPublicKeyFingerprint?: EventTicketVerificationContext["holderPublicKeyFingerprint"];
}

function assertReceiptSignerIsIndependent(
  receiptSigner: TicketRedemptionReceiptSigner,
  authoritySignerId: string,
  authorityKeyId: string,
  authorityKeyFingerprint: string,
  roster: readonly {
    readonly signerId: string;
    readonly keyId: string;
    readonly publicKeyFingerprint: string;
  }[],
): void {
  const identity = receiptSigner.identity;
  if (
    identity.signerId === authoritySignerId ||
    identity.keyId === authorityKeyId ||
    identity.keyFingerprint === authorityKeyFingerprint ||
    roster.some(
      (signer) =>
        signer.signerId === identity.signerId ||
        signer.keyId === identity.keyId ||
        signer.publicKeyFingerprint === identity.keyFingerprint,
    )
  ) {
    throw new TypeError(
      "The redemption receipt signer must use distinct signer ID, key ID, and key fingerprint from the authority and every enrolled signer.",
    );
  }
}

const issuedValidVerifications = new WeakMap<
  object,
  { readonly owner: object; readonly result: ValidTicketVerificationResult }
>();
const eventTicketVerifierTokens = new WeakMap<EventTicketVerifier, object>();

function registerVerifiedResult(
  result: TicketVerificationResult,
  owner: object,
): TicketVerificationResult {
  if (
    result.status !== "valid" ||
    result.eligible !== true ||
    result.authorityTrusted !== true ||
    result.contextFreshness !== "current"
  ) {
    return result;
  }
  const issued = Object.freeze({ ...result }) as ValidTicketVerificationResult;
  issuedValidVerifications.set(issued, { owner, result: issued });
  return issued;
}

function requireIssuedVerification(
  result: TicketVerificationResult,
  owner: object,
): ValidTicketVerificationResult {
  if (result === null || typeof result !== "object") {
    throw new TypeError(
      "Redemption requires a valid result returned by this event ticket verifier.",
    );
  }
  const issued = issuedValidVerifications.get(result);
  if (!issued || issued.owner !== owner) {
    throw new TypeError(
      "Redemption requires the original valid result returned by this exact verifier instance.",
    );
  }
  return issued.result;
}

function toFinalizedTicket(
  document: MajikTicketDocument,
  profiles?: TicketProfileRegistry,
): FinalizedTicket {
  const data = document.toData();
  if (!data.proofs) {
    throw new TypeError(
      "Redemption requires a parsed document with a complete finalized proof bundle.",
    );
  }
  return new FinalizedTicket(data as FinalizedTicketData, profiles);
}

function parseScanContext(
  context: EventTicketVerificationContext,
): ParsedEventTicketScanContext {
  try {
    if (!isPlainDataRecord(context)) {
      throw new TypeError(
        "Scan context must be a plain data object without accessors.",
      );
    }

    const expectedEventId = parseEventId(
      readRequiredDataProperty(context, "expectedEventId"),
    );
    const profileContext: Record<string, unknown> = { expectedEventId };

    for (const field of ["calendarDate", "sessionId", "gateId"] as const) {
      const value = readOptionalDataProperty(context, field);
      if (value === undefined) continue;
      if (
        typeof value !== "string" ||
        value.length === 0 ||
        value.trim() !== value ||
        value.length > 256
      ) {
        throw new TypeError(
          "Scan context " + field + " must be a non-empty bounded string.",
        );
      }
      profileContext[field] = value;
    }

    const holderFingerprint = readOptionalDataProperty(
      context,
      "holderPublicKeyFingerprint",
    );
    if (
      holderFingerprint !== undefined &&
      (typeof holderFingerprint !== "string" ||
        holderFingerprint.length === 0 ||
        holderFingerprint.trim() !== holderFingerprint ||
        holderFingerprint.length > 256)
    ) {
      throw new TypeError(
        "Scan context holderPublicKeyFingerprint must be a non-empty bounded string.",
      );
    }

    const calendarDate = profileContext.calendarDate;
    const sessionId = profileContext.sessionId;
    if (calendarDate !== undefined && !isCalendarDate(calendarDate as string)) {
      throw new TypeError(
        "Scan context calendarDate must be a real YYYY-MM-DD calendar date.",
      );
    }
    if (calendarDate !== undefined && sessionId !== undefined) {
      throw new TypeError(
        "Supply calendarDate for date access or session access, not both.",
      );
    }

    return Object.freeze({
      profileContext: Object.freeze(profileContext),
      ...(holderFingerprint === undefined
        ? {}
        : {
            holderPublicKeyFingerprint:
              holderFingerprint as EventTicketVerificationContext["holderPublicKeyFingerprint"],
          }),
    });
  } catch (cause) {
    if (cause instanceof TypeError) throw cause;
    throw new TypeError(
      "Scan context could not be read as a safe data object.",
      { cause },
    );
  }
}
function isPlainDataRecord(input: unknown): input is Record<string, unknown> {
  if (input === null || typeof input !== "object" || Array.isArray(input))
    return false;
  try {
    const prototype = Object.getPrototypeOf(input);
    if (prototype !== Object.prototype && prototype !== null) return false;
    const allowed = new Set([
      "expectedEventId",
      "calendarDate",
      "sessionId",
      "gateId",
      "holderPublicKeyFingerprint",
    ]);
    return Reflect.ownKeys(input).every((key) => {
      if (typeof key !== "string" || !allowed.has(key)) return false;
      const descriptor = Object.getOwnPropertyDescriptor(input, key);
      return descriptor !== undefined && "value" in descriptor;
    });
  } catch {
    // Proxies can throw from prototype, own-key, or descriptor traps.
    return false;
  }
}

function readRequiredDataProperty(
  record: Record<string, unknown>,
  key: string,
): unknown {
  const descriptor = Object.getOwnPropertyDescriptor(record, key);
  if (!descriptor || !("value" in descriptor)) {
    throw new TypeError(
      "Scan context requires an own data property named " + key + ".",
    );
  }
  return descriptor.value;
}

function readOptionalDataProperty(
  record: Record<string, unknown>,
  key: string,
): unknown {
  const descriptor = Object.getOwnPropertyDescriptor(record, key);
  if (!descriptor) return undefined;
  if (!("value" in descriptor)) {
    throw new TypeError(
      "Scan context properties must not use getters or setters.",
    );
  }
  return descriptor.value;
}

function isCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year!, month! - 1, day!));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month! - 1 &&
    date.getUTCDate() === day
  );
}

function sameSignerIdentity(
  left: {
    readonly signerId: string;
    readonly role: string;
    readonly keyId: string;
    readonly publicKeyFingerprint: string;
    readonly principalId?: string;
    readonly algorithmCapabilities: readonly string[];
    readonly verificationKeys: readonly {
      readonly id: string;
      readonly publicKey: string;
    }[];
    readonly scopes?: readonly string[];
    readonly notBefore?: string;
    readonly expiresAt?: string;
  },
  right: {
    readonly signerId: string;
    readonly role: string;
    readonly keyId: string;
    readonly publicKeyFingerprint: string;
    readonly principalId?: string;
    readonly algorithmCapabilities: readonly string[];
    readonly verificationKeys: readonly {
      readonly id: string;
      readonly publicKey: string;
    }[];
    readonly scopes?: readonly string[];
    readonly notBefore?: string;
    readonly expiresAt?: string;
  },
): boolean {
  const stringsEqual = (a: readonly string[], b: readonly string[]) =>
    [...a].sort().join("\u0000") === [...b].sort().join("\u0000");
  const leftKeys = [...left.verificationKeys].sort((a, b) =>
    a.id.localeCompare(b.id),
  );
  const rightKeys = [...right.verificationKeys].sort((a, b) =>
    a.id.localeCompare(b.id),
  );
  return (
    left.signerId === right.signerId &&
    left.role === right.role &&
    left.keyId === right.keyId &&
    left.publicKeyFingerprint === right.publicKeyFingerprint &&
    left.principalId === right.principalId &&
    left.notBefore === right.notBefore &&
    left.expiresAt === right.expiresAt &&
    stringsEqual(left.algorithmCapabilities, right.algorithmCapabilities) &&
    stringsEqual(left.scopes ?? [], right.scopes ?? []) &&
    leftKeys.length === rightKeys.length &&
    leftKeys.every(
      (key, index) =>
        key.id === rightKeys[index]?.id &&
        key.publicKey === rightKeys[index]!.publicKey,
    )
  );
}

function sameBytes(left: Uint8Array, right: Uint8Array): boolean {
  return (
    left.byteLength === right.byteLength &&
    left.every((value, index) => value === right[index])
  );
}

function isBinary(input: unknown): input is Uint8Array | ArrayBuffer {
  return input instanceof Uint8Array || input instanceof ArrayBuffer;
}

function isRecord(input: unknown): input is Record<string, unknown> {
  return input !== null && typeof input === "object" && !Array.isArray(input);
}
