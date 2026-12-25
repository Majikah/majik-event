/**
 * Stable MajikEvent domain facade.
 *
 * This entry intentionally excludes implementation helpers, validators,
 * aggregate reconstruction hooks, and Node filesystem adapters.
 */
export {
  MajikEvent,
  createMajikEvent,
  createEvent,
} from "./core/domain/event/majik-event.js";
export type {
  MajikEventCreateInput,
  MajikEventCreationResult,
} from "./core/domain/event/majik-event.js";

export type { MajikEventKeySource } from "./core/domain/authority/majik-event-key-source.js";
export type { EventAuthority } from "./core/domain/authority/event-authority.js";
export type { EventAuthorityIdentity } from "./core/domain/authority/event-authority-identity.js";
export type { EventAuthoritySnapshot } from "./core/domain/authority/event-authority-snapshot.js";
export type {
  EventAuthorityContextReference,
  EventAuthorityKeyState,
  EventAuthorityState,
} from "./core/domain/authority/event-authority-state.js";
export type {
  EventAuthorityBootstrapInput,
  EventAuthorityBootstrapResult,
  EventAuthorityContextPublishResult,
} from "./core/domain/authority/event-authority-bootstrap.js";
export type {
  EventIssuerDelegationInput,
  EventIssuerDelegationResult,
  EventIssuerRevocationInput,
  EventIssuerRevocationResult,
} from "./core/domain/authority/event-issuer-delegation.js";
export type {
  EventAuthorityKeyRotationInput,
  EventAuthorityKeyRotationResult,
} from "./core/domain/authority/event-authority-key-rotation.js";

export type {
  EventDetails,
  EventDetailsInput,
  EventDetailsUpdate,
} from "./core/domain/event/event-details.js";
export { BUILT_IN_EVENT_CATEGORIES } from "./core/domain/event/event-category.js";
export type {
  BuiltInEventCategory,
  CustomEventCategory,
  EventCategory,
} from "./core/domain/event/event-category.js";
export { EVENT_VISIBILITIES } from "./core/domain/event/event-visibility.js";
export type { EventVisibility } from "./core/domain/event/event-visibility.js";
export { EVENT_STATUSES } from "./core/domain/event/event-status.js";
export type { EventStatus } from "./core/domain/event/event-status.js";
export {
  EVENT_CAPABILITIES,
  deriveEventCapabilities,
} from "./core/domain/event/event-capabilities.js";
export type { EventCapability } from "./core/domain/event/event-capabilities.js";
export type {
  EventLifecycle,
  EventLifecycleSnapshot,
} from "./core/domain/event/event-lifecycle.js";
export type {
  EventActorReference,
  EventLifecycleCancellationInput,
  EventLifecycleCancellationResult,
  EventLifecycleTransitionInput,
  EventLifecycleTransitionRecord,
  EventLifecycleTransitionResult,
  EventMoveKind,
  EventMoveReference,
} from "./core/domain/event/event-lifecycle-transition.js";
export type { MajikEventSnapshot } from "./core/domain/event/event-snapshot.js";

export type {
  EventDate,
  EventDateInput,
} from "./core/domain/schedule/event-date.js";
export type {
  EventSession,
  EventSessionInput,
} from "./core/domain/schedule/event-session.js";
export type {
  EventSchedule,
  EventScheduleInput,
} from "./core/domain/schedule/event-schedule.js";
export type { ScheduleRevision } from "./core/domain/schedule/schedule-revision.js";
export type {
  EventScheduleAmendmentInput,
  EventScheduleAmendmentResult,
} from "./core/domain/schedule/schedule-amendment.js";

export type {
  EventVenue,
  EventVenueInput,
} from "./core/domain/venue/event-venue.js";
export type {
  EventPhysicalAddress,
  PhysicalVenue,
  PhysicalVenueInput,
} from "./core/domain/venue/physical-venue.js";
export type {
  OnlineVenue,
  OnlineVenueInput,
} from "./core/domain/venue/online-venue.js";
export type {
  HybridVenue,
  HybridVenueInput,
} from "./core/domain/venue/hybrid-venue.js";

export type {
  EventSeat,
  EventSeatInput,
} from "./core/domain/seating/event-seat.js";
export type {
  EventSeatingMode,
  EventSeatingPlan,
  EventSeatingPlanInput,
} from "./core/domain/seating/event-seating-plan.js";
export type {
  EventSeatAssignment,
  EventSeatAssignmentInput,
} from "./core/domain/seating/seat-assignment.js";

export * from "./core/domain/admission/index.js";

export * from "./core/domain/benefits/index.js";
export * from "./core/domain/content/index.js";
export * from "./core/domain/metadata/index.js";

export type {
  EventTicketIssueInput,
  EventTicketDraftInput,
  EventTicketMetadataExtensions,
} from "./core/domain/ticketing/event-ticket-issue-input.js";
export type {
  EventTicketMetadataOverride,
  EventTicketMetadataValue,
} from "./core/domain/ticketing/event-ticket-metadata.js";

/** Canonical identifiers and interoperability contracts reused from MajikTicket. */
export type {
  EventId,
  AuthorityId,
  AuthorityKeyId,
  SignerId,
  IssuerId,
  PendingTicket,
  TicketMetadata,
  TicketMetadataValue,
  TicketProfileDraftInput,
  EventTicketInclusion,
  EventInclusionSource,
  EventInclusionRedemption,
  TicketValidityRequest,
  TicketUsagePolicy,
  TicketSigningPolicy,
  TicketHolderPolicy,
  TicketTransferPolicy,
  TicketSupersessionReference,
  AuthorityContextReference,
  AuthorityManifestPolicy,
  AuthorityIssuerDelegation,
  AuthorityKeyTransition,
  AuthorityTrustAnchor,
  AuthorityTrustBundle,
  AuthorityManifestCheckpoint,
  AuthoritySignerRosterSnapshot,
  SignedAuthorityManifest,
  SignedTicketStatusUpdate,
  SignedAuthorityContextUpdate,
  TicketAuthorityIdentity,
  TicketSignerIdentity,
  TicketTrustReference,
  AuthorityContextSnapshot,
  FinalizedTicket,
  MajikTicketDocument,
  TicketVerificationResult,
  ValidTicketVerificationResult,
  RedemptionResult,
  TicketRedemptionAttempt,
  RedemptionStore,
  TicketRedemptionReceiptSigner,
  TicketRedemptionReceiptSignerIdentity,
  ClockProvider,
  TicketProfileRegistry,
  HolderSignerResolver,
  AuthorityContextResolution,
  AuthoritySignerRosterResolver,
  TicketStatusResolver,
  TrustResolver,
  MajikKeySignerBinding,
  TicketJsonValue,
} from "@majikah/majik-ticket";

/** MajikKey remains a direct dependency and the owner of all key semantics. */
export type {
  MajikKey,
  MajikKeyDangerousJSON,
  MajikKeyFingerprint,
  MajikKeyJSON,
  MnemonicLanguage,
} from "@majikah/majik-key";

/** Complete MajikTicket issuance, verification, and redemption integration. */
export {
  EventTicketLifecycle,
  EventTicketVerifier,
  EventTicketAdmissionService,
  createEventTicketLifecycle,
  createEventTicketVerifier,
  createEventTicketAdmissionService,
} from "./adapters/majik-ticket/event-ticket-lifecycle.js";
export type {
  EventTicketTrustMaterial,
  EventTicketVerificationOptions,
  EventTicketVerificationContext,
  EventTicketLifecycleOptions,
  EventTicketAdmissionOptions,
} from "./adapters/majik-ticket/event-ticket-lifecycle.js";
