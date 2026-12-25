import { describe, expect, it } from "vitest";
import {
  EventTicketAdmissionService,
  EventTicketLifecycle,
  EventTicketVerifier,
} from "../../../src/adapters/majik-ticket/event-ticket-lifecycle.js";

describe("event ticket service construction boundary", () => {
  it("prevents direct EventTicketVerifier construction", () => {
    expect(() =>
      Reflect.construct(EventTicketVerifier, [Symbol("forged-factory-token")]),
    ).toThrow(/through its factory/i);
  });

  it("prevents direct EventTicketAdmissionService construction", () => {
    expect(() =>
      Reflect.construct(EventTicketAdmissionService, [
        Symbol("forged-factory-token"),
      ]),
    ).toThrow(/through its factory/i);
  });

  it("prevents direct EventTicketLifecycle construction", () => {
    expect(() =>
      Reflect.construct(EventTicketLifecycle, [Symbol("forged-factory-token")]),
    ).toThrow(/through its factory/i);
  });
});
