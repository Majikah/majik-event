import type { EventTicketInclusion } from "@majikah/majik-ticket";
export interface EventBenefit {
  readonly benefitId: string;
  readonly name: string;
  readonly description?: string;
  readonly inclusion: EventTicketInclusion;
}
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
