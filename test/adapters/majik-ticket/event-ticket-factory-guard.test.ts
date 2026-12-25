import { describe, expect, it } from "vitest";
import {
  EventTicketAdmissionService,
  EventTicketLifecycle,
  EventTicketVerifier,
} from "../../../src/adapters/majik-ticket/event-ticket-lifecycle.js";

describe("event ticket service construction boundary", () => {
  it.each([
    ["EventTicketVerifier", EventTicketVerifier],
    ["EventTicketAdmissionService", EventTicketAdmissionService],
    ["EventTicketLifecycle", EventTicketLifecycle],
  ])("%s rejects construction without its private factory token", (_name, Constructor) => {
    expect(() => Reflect.construct(Constructor, [Symbol("forged-factory-token")]))
      .toThrow(/through its factory/i);
  });
});
