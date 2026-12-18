import type { CalendarRef, Holiday, HolidayPolicy } from "../types";
import type { ISODate } from "../dates";

export interface EffectiveHoliday {
  holiday: Holiday;
  /** The date the day off is actually taken (observed date if set, else statutory date). */
  effectiveDate: ISODate;
  name: string;
  halfDay: boolean;
  eligible: boolean;
  /** Human-readable explanation for the decision. */
  reason: string;
  calendar?: CalendarRef;
}

export function inPolicyScope(cal: CalendarRef | undefined, policy: HolidayPolicy): boolean {
  if (!cal) return false;
  // Company calendars are granted by the employer, so they are in scope for every policy
  // except an explicit "custom" policy that did not enable them.
  switch (policy.type) {
    case "work":
      return cal.role === "work" || cal.role === "company";
    case "client":
      return cal.role === "client" || cal.role === "company";
    case "both":
      return cal.role === "work" || cal.role === "client" || cal.role === "company";
    case "company":
      return cal.role === "company";
    case "custom":
      return policy.enabledCalendarIds.includes(cal.id);
  }
}

export function effectiveDateOf(h: Holiday, policy: HolidayPolicy): ISODate {
  const ov = policy.overrides[h.id];
  if (ov && ov.observedDate !== undefined) return ov.observedDate ?? h.date;
  return h.observedDate ?? h.date;
}

/**
 * Decide whether a holiday is a day off for this user under the given policy.
 * Order of precedence: explicit user override > observance rule > calendar scope >
 * "selected only" mode > optional holiday rule > default (eligible).
 */
export function evaluateHoliday(
  h: Holiday,
  calendars: Map<string, CalendarRef>,
  policy: HolidayPolicy,
): EffectiveHoliday {
  const cal = calendars.get(h.calendarId);
  const ov = policy.overrides[h.id];
  const base = {
    holiday: h,
    effectiveDate: effectiveDateOf(h, policy),
    name: ov?.name?.trim() || h.name,
    halfDay: ov?.halfDay ?? h.halfDay ?? false,
    calendar: cal,
  };

  if (ov?.eligible === true) return { ...base, eligible: true, reason: "You marked this holiday as applicable to you." };
  if (ov?.eligible === false) return { ...base, eligible: false, reason: "You marked this holiday as not applicable to you." };

  if (h.category === "observance")
    return { ...base, eligible: false, reason: "Observance only – not a day off unless you opt in." };

  if (!inPolicyScope(cal, policy))
    return { ...base, eligible: false, reason: `Not covered by your holiday policy (${cal?.label ?? "unknown calendar"}).` };

  if (policy.type === "both" && policy.bothMode === "selected" && cal?.role !== "company")
    return { ...base, eligible: false, reason: "Your policy applies only individually selected holidays; this one is not selected." };

  if (h.category === "optional" || !h.mandatory)
    return policy.includeOptional
      ? { ...base, eligible: true, reason: "Optional holiday – included by your planning preferences." }
      : { ...base, eligible: false, reason: "Optional holiday – not included in your plan." };

  return { ...base, eligible: true, reason: `Applies under your policy (${cal?.label ?? ""}).` };
}

/**
 * Evaluate all holidays and collapse them per effective date. Several calendars can
 * contain the same date (or the same holiday under different names): the day is still
 * a single day off, so consumers should count dates, not holiday records.
 */
export function evaluateAll(
  holidays: Holiday[],
  calendars: CalendarRef[],
  policy: HolidayPolicy,
): EffectiveHoliday[] {
  const map = new Map(calendars.map((c) => [c.id, c]));
  return holidays.map((h) => evaluateHoliday(h, map, policy));
}
