import { type DayNum, yearOf } from "../dates";
import type { YearEntitlement } from "../types";
import type { CalendarModel } from "./model";

export interface BalanceSummary {
  year: number;
  entitled: number;
  carriedForward: number;
  openingUsed: number;
  /** entitled + carried forward */
  pool: number;
  usedApproved: number;
  usedPending: number;
  usedPlanned: number;
  /** tracked leave deducted from the annual pool (all statuses) */
  usedTracked: number;
  /** total consumed incl. openingUsed */
  usedTotal: number;
  remaining: number;
  overdrawn: boolean;
  optional: { granted: number; used: number; remaining: number };
  /** Days covered by annual leave that cost nothing (weekends, holidays, shutdowns). */
  freeDaysInLeave: number;
  /** Days of non-annual leave (sick/unpaid/other) – tracked but not deducted. */
  otherLeaveDays: number;
}

const num = (n: unknown) => (typeof n === "number" && Number.isFinite(n) && n > 0 ? n : 0);

export function sanitizeEntitlement(e?: Partial<YearEntitlement>): YearEntitlement {
  return {
    entitled: num(e?.entitled),
    carriedForward: num(e?.carriedForward),
    openingUsed: num(e?.openingUsed),
    optionalDays: num(e?.optionalDays),
  };
}

export const EMPTY_ENTITLEMENT: YearEntitlement = {
  entitled: 0,
  carriedForward: 0,
  openingUsed: 0,
  optionalDays: 0,
};

/**
 * Leave balance for one calendar year. Leave that spans a year boundary is split by the
 * calendar year each *day* falls in, so December days debit the old year and January days
 * debit the new one. Overlapping / duplicate entries are collapsed per day. A day is only
 * charged if the policy says it costs leave (weekends and eligible holidays are free by
 * default).
 */
export function computeBalance(
  model: CalendarModel,
  year: number,
  entitlement?: Partial<YearEntitlement>,
): BalanceSummary {
  const ent = sanitizeEntitlement(entitlement);
  let approved = 0;
  let pending = 0;
  let planned = 0;
  let optionalUsed = 0;
  let free = 0;
  let other = 0;

  const days: DayNum[] = model.leaveDayNums();
  for (const d of days) {
    if (yearOf(d) !== year) continue;
    const info = model.info(d);
    const leave = info.leave!;
    const charge = info.chargeIfLeave;
    if (leave.type === "annual") {
      if (charge === 0) free++;
      if (leave.status === "approved") approved += charge;
      else if (leave.status === "pending") pending += charge;
      else planned += charge;
    } else if (leave.type === "optional") {
      optionalUsed += charge;
    } else {
      other += charge;
    }
  }

  const pool = ent.entitled + ent.carriedForward;
  const usedTracked = approved + pending + planned;
  const usedTotal = ent.openingUsed + usedTracked;
  const remaining = pool - usedTotal;
  return {
    year,
    entitled: ent.entitled,
    carriedForward: ent.carriedForward,
    openingUsed: ent.openingUsed,
    pool,
    usedApproved: approved,
    usedPending: pending,
    usedPlanned: planned,
    usedTracked,
    usedTotal,
    remaining,
    overdrawn: remaining < 0,
    optional: {
      granted: ent.optionalDays,
      used: optionalUsed,
      remaining: ent.optionalDays - optionalUsed,
    },
    freeDaysInLeave: free,
    otherLeaveDays: other,
  };
}

/** Leave that applying `[start,end]` (inclusive, ISO) would consume for each calendar year. */
export function previewCharge(
  model: CalendarModel,
  startDay: DayNum,
  endDayInclusive: DayNum,
): Map<number, number> {
  const out = new Map<number, number>();
  for (let d = startDay; d <= endDayInclusive; d++) {
    const i = model.info(d);
    if (i.leave) continue; // already covered by existing leave
    const y = yearOf(d);
    out.set(y, (out.get(y) ?? 0) + i.chargeIfLeave);
  }
  return out;
}
