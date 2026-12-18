import { type DayNum, yearEndExclusive, yearOf, yearStart } from "../dates";
import type { PlanningPrefs, YearEntitlement } from "../types";
import { type BalanceSummary, computeBalance } from "./balance";
import { type Break, findBreaks } from "./breaks";
import { CalendarModel } from "./model";
import { optimize } from "./optimizer";

export interface YearStats {
  year: number;
  /** distinct eligible holiday dates in the year (several calendars on one date count once) */
  eligibleHolidayDates: number;
  /** of which fall on a scheduled working day (i.e. actually save leave) */
  eligibleOnWorkdays: number;
  halfDayHolidays: number;
  weekendDays: number;
  totalDaysOff: number;
  plannedLeaveDays: number;
  longestBreak: Break | null;
  breaks: Break[];
  /** breaks of >= 3 days that need no leave at all */
  freeLongWeekends: Break[];
  balance: BalanceSummary;
}

export function yearStats(model: CalendarModel, year: number, entitlement?: Partial<YearEntitlement>): YearStats {
  const a = yearStart(year);
  const b = yearEndExclusive(year);
  let holidays = 0, onWork = 0, half = 0, weekend = 0, off = 0, planned = 0;
  for (let d = a; d < b; d++) {
    const i = model.info(d);
    if (i.fullHoliday) {
      holidays++;
      if (i.scheduledWorking) onWork++;
    } else if (i.halfHoliday) half++;
    if (!i.scheduledWorking) weekend++;
    if (i.isOff) off++;
    if (i.leave && i.leave.type === "annual") planned += i.chargeIfLeave;
  }
  // include neighbouring days so a break spanning New Year is measured in full
  const breaks = findBreaks(model, a - 30, b + 30, 1).filter((br) => br.end > a && br.start < b);
  const longest = breaks.reduce<Break | null>((m, x) => (!m || x.length > m.length ? x : m), null);
  const free = breaks.filter((br) => br.length >= 3 && br.leaveCost === 0 && br.holidayDays + br.shutdownDays > 0);
  return {
    year,
    eligibleHolidayDates: holidays,
    eligibleOnWorkdays: onWork,
    halfDayHolidays: half,
    weekendDays: weekend,
    totalDaysOff: off,
    plannedLeaveDays: planned,
    longestBreak: longest,
    breaks,
    freeLongWeekends: free,
    balance: computeBalance(model, year, entitlement),
  };
}

/**
 * Leave optimisation score (0–100): how much of the days-off a *perfect* use of the
 * same amount of leave could have produced is captured by the user's committed leave.
 * Returns null when there is no leave to score.
 */
export function optimizationScore(
  model: CalendarModel,
  year: number,
  prefs: PlanningPrefs,
): { score: number; gain: number; bestGain: number; leaveUsed: number } | null {
  const a = yearStart(year);
  const b = yearEndExclusive(year);
  const breaks = findBreaks(model, a - 30, b + 30, 1).filter((br) => br.leaveCost > 0 && br.end > a && br.start < b);
  const leaveUsed = breaks.reduce((s, x) => s + x.leaveCost, 0);
  if (leaveUsed <= 0) return null;
  const gain = breaks.reduce((s, x) => s + (x.length - x.leaveCost), 0);

  const bare = new CalendarModel({ ...model.input, leave: [] });
  const best = optimize({
    model: bare,
    year,
    budget: leaveUsed,
    prefs: { ...prefs, mode: "efficiency", maxLeaveDays: null, minBreakLength: 1, allowMonFri: true, excludedDates: [], excludedMonths: [] },
  });
  const bestGain = best.planDaysOff - best.planCost;
  if (bestGain <= 0) return null;
  return { score: Math.max(0, Math.min(100, Math.round((gain / bestGain) * 100))), gain, bestGain, leaveUsed };
}

export function yearOfDay(d: DayNum) {
  return yearOf(d);
}
