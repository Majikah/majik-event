import { describe, expect, it } from "vitest";
import {
  parseAuthorityId,
  parseAuthorityKeyId,
  parseEventId,
  parseSignerId
} from "@majikah/majik-ticket";
import type { EventAuthority } from "../../src/core/domain/authority/event-authority.js";
import { testEventAuthority } from "./event-fixtures.js";
import { MajikEvent, createMajikEventShell } from "../../src/core/domain/event/majik-event.js";
import type {
  EventActorReference,
  EventMoveReference
} from "../../src/core/domain/event/event-lifecycle-transition.js";
import type { EventStatus } from "../../src/core/domain/event/event-status.js";
import type { EventAuthorityIdentity } from "../../src/core/domain/authority/event-authority-identity.js";
import {
  createInitialEventLifecycle,
  transitionEventLifecycle,
  assertEventCanIssueTicket
} from "../../src/core/services/event-lifecycle-service.js";

const actor: EventActorReference = {
  kind: "authority",
  authorityId: parseAuthorityId("authority-1"),
  signerId: parseSignerId("signer-1")
};

const scheduleMove: EventMoveReference = {
  kind: "schedule",
  scheduleRevision: 2
};

function movedLifecycle(): ReturnType<typeof createInitialEventLifecycle> {
  const scheduled = transitionEventLifecycle(createInitialEventLifecycle(), {
    to: "scheduled",
    occurredAt: "2026-12-24T09:00:00.000Z",
    actor
  }).lifecycle;
  return transitionEventLifecycle(scheduled, {
    to: "moved",
    occurredAt: "2026-12-24T10:00:00.000Z",
    actor,
    reason: "Venue/time change",
    move: scheduleMove
  }).lifecycle;
}

describe("event lifecycle state machine", () => {
  it.each([
    ["draft", "scheduled"],
    ["draft", "cancelled"],
    ["scheduled", "ongoing"],
    ["scheduled", "postponed"],
    ["scheduled", "moved"],
    ["scheduled", "cancelled"],
    ["postponed", "moved"],
    ["postponed", "scheduled"],
    ["postponed", "cancelled"],
    ["ongoing", "postponed"],
    ["ongoing", "moved"],
    ["ongoing", "completed"],
    ["ongoing", "cancelled"]
  ] as const)("allows %s -> %s", (from, to) => {
    const lifecycle = from === "draft"
      ? createInitialEventLifecycle()
      : createLifecycleAt(from);
    const result = transitionEventLifecycle(lifecycle, {
      to,
      occurredAt: "2026-12-24T10:00:00.000Z",
      actor,
      ...(to === "moved" ? { reason: "Schedule changed", move: scheduleMove } : {}),
      ...(to === "postponed" || to === "cancelled" ? { reason: "Operational reason" } : {})
    });

    expect(result.lifecycle.status).toBe(to);
    expect(result.transition.from).toBe(from);
    expect(result.transition.to).toBe(to);
    expect(result.transition.revision).toBe(lifecycle.history.length + 1);
  });

  it.each(
    (["draft", "scheduled", "ongoing", "postponed", "moved", "cancelled", "completed"] as const)
      .flatMap((from) =>
        (["draft", "scheduled", "ongoing", "postponed", "moved", "cancelled", "completed"] as const)
          .map((to) => [from, to] as const)
      )
  )("enforces the full transition matrix: %s -> %s", (from, to) => {
    const lifecycle = createLifecycleAt(from);
    const move = {
      kind: "schedule" as const,
      scheduleRevision: from === "moved" ? 2 : 4
    };
    const confirmedMove = {
      ...move,
      confirmedAt: "2026-12-24T10:05:00.000Z",
      publishedAt: "2026-12-24T10:06:00.000Z"
    };
    const input = {
      to,
      occurredAt: "2026-12-24T10:07:00.000Z",
      actor,
      ...(["postponed", "moved", "cancelled"].includes(to)
        ? { reason: "Matrix test" }
        : {}),
      ...(to === "moved" ? { move } : {}),
      ...(from === "moved" && (to === "scheduled" || to === "ongoing")
        ? { move: confirmedMove }
        : {})
    };
    const allowed: Readonly<Record<EventStatus, readonly EventStatus[]>> = {
      draft: ["scheduled", "cancelled"],
      scheduled: ["ongoing", "postponed", "moved", "cancelled"],
      ongoing: ["postponed", "moved", "completed", "cancelled"],
      postponed: ["moved", "scheduled", "cancelled"],
      moved: ["scheduled", "ongoing", "cancelled"],
      cancelled: [],
      completed: []
    };

    if ((allowed[from] ?? []).includes(to)) {
      expect(() => transitionEventLifecycle(lifecycle, input)).not.toThrow();
    } else {
      expect(() => transitionEventLifecycle(lifecycle, input)).toThrow();
    }
  });

  it.each(["cancelled", "completed"] as const)(
    "treats %s as terminal",
    (status) => {
      const lifecycle = createLifecycleAt(status);

      expect(() => transitionEventLifecycle(lifecycle, {
        to: "scheduled",
        occurredAt: "2026-12-24T10:00:00.000Z",
        actor
      })).toThrow();
    }
  );

  it.each([
    ["draft", "ongoing"],
    ["draft", "postponed"],
    ["scheduled", "completed"],
    ["postponed", "ongoing"],
    ["completed", "cancelled"],
    ["cancelled", "completed"]
  ] as const)("rejects %s -> %s", (from, to) => {
    const lifecycle = from === "draft"
      ? createInitialEventLifecycle()
      : createLifecycleAt(from);

    expect(() => transitionEventLifecycle(lifecycle, {
      to,
      occurredAt: "2026-12-24T10:00:00.000Z",
      actor,
      reason: "Invalid transition"
    })).toThrow();
  });

  it("requires a move reference containing the revision affected by the move", () => {
    expect(() => transitionEventLifecycle(createLifecycleAt("scheduled"), {
      to: "moved",
      occurredAt: "2026-12-24T10:00:00.000Z",
      actor,
      reason: "Date changed"
    })).toThrow();
  });

  it.each([
    {
      move: { kind: "schedule", scheduleRevision: 2 },
      expectedKind: "schedule"
    },
    {
      move: { kind: "venue", venueRevision: 3 },
      expectedKind: "venue"
    },
    {
      move: { kind: "both", scheduleRevision: 2, venueRevision: 3 },
      expectedKind: "both"
    }
  ] as const)("records a $expectedKind move reference", ({ move, expectedKind }) => {
    const result = transitionEventLifecycle(createLifecycleAt("scheduled"), {
      to: "moved",
      occurredAt: "2026-12-24T10:00:00.000Z",
      actor,
      reason: "Event moved",
      move
    });

    expect(result.lifecycle.status).toBe("moved");
    expect(result.lifecycle.pendingMove).toEqual(move);
    expect(result.transition.move).toEqual(move);
    expect(result.transition.move?.kind).toBe(expectedKind);
  });

  it("keeps a moved event ineligible until the exact replacement is confirmed and published", () => {
    const pending = movedLifecycle();

    expect(pending.status).toBe("moved");
    expect(() => assertEventCanIssueTicket(pending)).toThrow();

    const confirmedMove: EventMoveReference = {
      ...scheduleMove,
      confirmedAt: "2026-12-24T10:05:00.000Z",
      publishedAt: "2026-12-24T10:06:00.000Z"
    };
    const scheduled = transitionEventLifecycle(pending, {
      to: "scheduled",
      occurredAt: "2026-12-24T10:07:00.000Z",
      actor,
      move: confirmedMove
    });

    expect(scheduled.lifecycle.status).toBe("scheduled");
    expect(scheduled.lifecycle.pendingMove).toBeUndefined();
    expect(scheduled.transition.move).toEqual(confirmedMove);
  });

  it("rejects confirmation for a different revision", () => {
    const pending = movedLifecycle();

    expect(() => transitionEventLifecycle(pending, {
      to: "scheduled",
      occurredAt: "2026-12-24T10:07:00.000Z",
      actor,
      move: {
        kind: "schedule",
        scheduleRevision: 3,
        confirmedAt: "2026-12-24T10:05:00.000Z",
        publishedAt: "2026-12-24T10:06:00.000Z"
      }
    })).toThrow();
  });

  it("rejects publication before confirmation or transition before publication", () => {
    const pending = movedLifecycle();

    expect(() => transitionEventLifecycle(pending, {
      to: "scheduled",
      occurredAt: "2026-12-24T10:07:00.000Z",
      actor,
      move: {
        ...scheduleMove,
        confirmedAt: "2026-12-24T10:06:00.000Z",
        publishedAt: "2026-12-24T10:05:00.000Z"
      }
    })).toThrow();

    expect(() => transitionEventLifecycle(pending, {
      to: "scheduled",
      occurredAt: "2026-12-24T10:05:00.000Z",
      actor,
      move: {
        ...scheduleMove,
        confirmedAt: "2026-12-24T10:04:00.000Z",
        publishedAt: "2026-12-24T10:06:00.000Z"
      }
    })).toThrow();
  });

  it("requires reasons for postponement, movement, and cancellation", () => {
    for (const to of ["postponed", "moved", "cancelled"] as const) {
      expect(() => transitionEventLifecycle(createLifecycleAt(
        to === "moved" ? "scheduled" : "scheduled"
      ), {
        to,
        occurredAt: "2026-12-24T10:00:00.000Z",
        actor,
        ...(to === "moved" ? { move: scheduleMove } : {})
      })).toThrow();
    }
  });

  it("validates the actor and explicit occurrence timestamp", () => {
    expect(() => transitionEventLifecycle(createInitialEventLifecycle(), {
      to: "scheduled",
      occurredAt: "not-a-timestamp",
      actor
    })).toThrow();

    expect(() => transitionEventLifecycle(createInitialEventLifecycle(), {
      to: "scheduled",
      occurredAt: "2026-12-24T10:00:00.000Z",
      actor: { kind: "authority", authorityId: "", signerId: "" } as EventActorReference
    })).toThrow();
  });

  it("appends a new immutable history without mutating the prior lifecycle", () => {
    const initial = createInitialEventLifecycle();
    const first = transitionEventLifecycle(initial, {
      to: "scheduled",
      occurredAt: "2026-12-24T10:00:00.000Z",
      actor
    });
    const second = transitionEventLifecycle(first.lifecycle, {
      to: "ongoing",
      occurredAt: "2026-12-24T11:00:00.000Z",
      actor
    });

    expect(initial.history).toHaveLength(0);
    expect(first.lifecycle.history).toHaveLength(1);
    expect(second.lifecycle.history).toHaveLength(2);
    expect(first.lifecycle.history).not.toBe(second.lifecycle.history);
    expect(Object.isFrozen(second.lifecycle.history)).toBe(true);
    expect(Object.isFrozen(second.lifecycle.history[1])).toBe(true);
  });

  it.each(["draft", "postponed", "moved", "cancelled", "completed"] as const)(
    "blocks new ticket issuance while status is %s",
    (status) => {
      const lifecycle = status === "moved" ? movedLifecycle() : createLifecycleAt(status);
      expect(() => assertEventCanIssueTicket(lifecycle)).toThrow();
    }
  );

  it.each(["scheduled", "ongoing"] as const)(
    "allows new ticket issuance while status is %s",
    (status) => {
      expect(() => assertEventCanIssueTicket(createLifecycleAt(status))).not.toThrow();
    }
  );

  it("does not change the EventId during lifecycle transitions", () => {
    const eventId = parseEventId("00000000-0000-4000-8000-000000000001");
    const authorityId = parseAuthorityId("authority-1");
    const signerId = parseSignerId("signer-1");
    const authorityKeyId = parseAuthorityKeyId("key-1");
    const keyFingerprint = "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=";
    const identity: EventAuthorityIdentity = {
      authorityId,
      signerId,
      authorityKeyId,
      keyFingerprint,
      signer: {
        signerId,
        role: "authority",
        keyId: authorityKeyId,
        publicKeyFingerprint: keyFingerprint,
        algorithmCapabilities: [],
        verificationKeys: [],
        principalId: authorityId
      },
      publicIdentity: {
        authorityId,
        keyId: authorityKeyId,
        publicKeyFingerprint: keyFingerprint,
        publicKey: new Uint8Array(32),
        algorithmCapabilities: []
      }
    };
    const authority: EventAuthority = {
      ...testEventAuthority,
      authorityId,
      identity,
      state: {
        ...testEventAuthority.state,
        lockState: "unlocked",
        activeAuthorityKeyId: authorityKeyId,
        rotationRevision: 0
      }
    };
    const event = createMajikEventShell({
      eventId,
      authorityId,
      lifecycle: createInitialEventLifecycle(),
      details: { name: "Lifecycle fixture" }
    }, authority);

    event.applyLifecycleTransition({
      to: "scheduled",
      occurredAt: "2026-12-24T10:00:00.000Z",
      actor
    });

    expect(event.eventId).toBe(eventId);
    expect(event.status).toBe("scheduled");
    expect(event.lifecycle.history).toHaveLength(1);
    expect(event).toBeInstanceOf(MajikEvent);
  });
});

function createLifecycleAt(status: EventStatus) {
  if (status === "draft") return createInitialEventLifecycle();
  if (status === "moved") return movedLifecycle();

  const initial = createInitialEventLifecycle();
  const transitions: Readonly<Record<Exclude<EventStatus, "draft" | "moved">, readonly EventStatus[]>> = {
    scheduled: ["scheduled"],
    ongoing: ["scheduled", "ongoing"],
    postponed: ["scheduled", "postponed"],
    cancelled: ["cancelled"],
    completed: ["scheduled", "ongoing", "completed"]
  };

  let lifecycle = initial;
  for (const to of transitions[status] ?? []) {
    lifecycle = transitionEventLifecycle(lifecycle, {
      to,
      occurredAt: "2026-12-24T10:00:00.000Z",
      actor,
      ...(["postponed", "cancelled", "completed"].includes(to) ? { reason: "Test transition" } : {})
    }).lifecycle;
  }
  return lifecycle;
}
