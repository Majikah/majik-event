import {
  parseAuthorityId,
  parseEventId
} from "@majikah/majik-ticket";
import type { AuthorityId, EventId } from "@majikah/majik-ticket";
import type { EventAuthority } from "../authority/event-authority.js";
import type { EventLifecycle } from "./event-lifecycle.js";
import type {
  EventLifecycleTransitionInput,
  EventLifecycleTransitionRecord
} from "./event-lifecycle-transition.js";
import {
  assertEventCanIssueTicket,
  transitionEventLifecycle
} from "../../services/event-lifecycle-service.js";

interface MajikEventInternalState<TCustom extends object> {
  readonly eventId: EventId;
  readonly authorityId: AuthorityId;
  readonly lifecycle: EventLifecycle;
  readonly metadataExtensions?: TCustom;
}

/**
 * Aggregate root for one event occurrence. Additional domain state and public
 * factory/metadata methods are introduced in their dedicated implementation
 * tasks. The class never exposes its underlying MajikKey.
 */
export class MajikEvent<TCustom extends object = Record<never, never>> {
  readonly #eventId: EventId;
  readonly #authorityId: AuthorityId;
  readonly #authority: EventAuthority;
  #lifecycle: EventLifecycle;

  private constructor(
    state: MajikEventInternalState<TCustom>,
    authority: EventAuthority
  ) {
    this.#eventId = parseEventId(state.eventId);
    this.#authorityId = parseAuthorityId(state.authorityId);
    if (authority.authorityId !== this.#authorityId) {
      throw new TypeError("EventAuthority authorityId must match the event aggregate.");
    }
    this.#authority = authority;
    this.#lifecycle = cloneLifecycle(state.lifecycle);
    Object.freeze(this);
  }

  get eventId(): EventId {
    return this.#eventId;
  }

  get authorityId(): AuthorityId {
    return this.#authorityId;
  }

  get authority(): EventAuthority {
    return this.#authority;
  }

  get status() {
    return this.#lifecycle.status;
  }

  get lifecycle(): Readonly<EventLifecycle> {
    return cloneLifecycle(this.#lifecycle);
  }

  /** @internal Constructor bridge for the package's future validated factory. */
  static fromValidatedState<TCustom extends object>(
    state: MajikEventInternalState<TCustom>,
    authority: EventAuthority
  ): MajikEvent<TCustom> {
    return new MajikEvent(state, authority);
  }

  /** @internal Applies a pure, validated transition to this aggregate. */
  applyLifecycleTransition(
    input: EventLifecycleTransitionInput
  ): EventLifecycleTransitionRecord {
    const result = transitionEventLifecycle(this.#lifecycle, input);
    this.#lifecycle = result.lifecycle;
    return result.transition;
  }

  /** @internal Ticket issuance guard shared by both future issuance surfaces. */
  assertCanIssueTicket(): void {
    assertEventCanIssueTicket(this.#lifecycle);
  }
}

/** @internal Internal factory for lifecycle tests and the later public factory. */
export function createMajikEventShell<TCustom extends object>(
  state: MajikEventInternalState<TCustom>,
  authority: EventAuthority
): MajikEvent<TCustom> {
  return MajikEvent.fromValidatedState(state, authority);
}

function cloneLifecycle(lifecycle: EventLifecycle): EventLifecycle {
  const history = Object.freeze(lifecycle.history.map((entry) => Object.freeze({
    ...entry,
    actor: Object.freeze({ ...entry.actor }),
    ...(entry.move === undefined
      ? {}
      : { move: Object.freeze({ ...entry.move }) })
  })));

  return Object.freeze({
    status: lifecycle.status,
    history,
    ...(lifecycle.pendingMove === undefined
      ? {}
      : { pendingMove: Object.freeze({ ...lifecycle.pendingMove }) })
  });
}
