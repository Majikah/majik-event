import type { EventTicketInclusion } from "@majikah/majik-ticket";
/** Public interface describing event benefit in the MajikEvent domain. */
export interface EventBenefit {
  readonly benefitId: string;
  readonly name: string;
  readonly description?: string;
  readonly inclusion: EventTicketInclusion;
}
/** Validated input shape for event benefit operations in MajikEvent. */
export type EventBenefitInput = EventBenefit;
export function eventBenefitToTicketInclusion(
  benefit: EventBenefit,
): EventTicketInclusion {
  const redemption = benefit.inclusion.redemption;
  return Object.freeze({
    ...benefit.inclusion,
    source: Object.freeze({ ...benefit.inclusion.source }),
    redemption:
      redemption.mode === "per-date"
        ? Object.freeze({
            mode: "per-date",
            dates: Object.freeze([...redemption.dates]),
          })
        : redemption.mode === "per-session"
          ? Object.freeze({
              mode: "per-session",
              sessionIds: Object.freeze([...redemption.sessionIds]),
            })
          : Object.freeze({ mode: "once" }),
  });
}
