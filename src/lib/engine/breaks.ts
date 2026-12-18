import { type DayNum } from "../dates";
import type { CalendarModel } from "./model";

export type DayClass = "leave" | "weekend" | "holiday" | "shutdown" | "working";

export function classifyDay(model: CalendarModel, day: DayNum, extraLeave?: ReadonlySet<DayNum>): DayClass {
  const i = model.info(day);
  if (extraLeave?.has(day)) return "leave";
  if (i.leave && i.chargeIfLeave > 0) return "leave";
  if (!i.scheduledWorking) return "weekend";
  if (i.fullHoliday) return "holiday";
  if (i.shutdown) return "shutdown";
  if (i.leave) return "leave";
  return "working";
}

export interface Break {
  start: DayNum;
  /** exclusive */
  end: DayNum;
  length: number;
  weekendDays: number;
  holidayDays: number;
  shutdownDays: number;
  leaveDays: number;
  /** annual leave actually deducted by this break */
  leaveCost: number;
  holidayNames: string[];
}

export function summariseRange(
  model: CalendarModel,
  start: DayNum,
  end: DayNum,
  extraLeave?: ReadonlySet<DayNum>,
): Break {
  let weekend = 0, holiday = 0, shutdown = 0, leave = 0, cost = 0;
  const names: string[] = [];
  const seen = new Set<string>();
  for (let d = start; d < end; d++) {
    const c = classifyDay(model, d, extraLeave);
    if (c === "weekend") weekend++;
    else if (c === "holiday") holiday++;
    else if (c === "shutdown") shutdown++;
    else if (c === "leave") leave++;
    const i = model.info(d);
    if (i.leave && !extraLeave?.has(d)) cost += i.chargeIfLeave;
    for (const h of i.eligible) {
      if (!h.halfDay && !seen.has(h.name + d)) {
        seen.add(h.name + d);
        names.push(h.name);
      }
    }
  }
  return {
    start,
    end,
    length: end - start,
    weekendDays: weekend,
    holidayDays: holiday,
    shutdownDays: shutdown,
    leaveDays: leave,
    leaveCost: cost,
    holidayNames: names,
  };
}

/** Maximal runs of consecutive days off (incl. booked leave) inside [start, end). */
export function findBreaks(
  model: CalendarModel,
  start: DayNum,
  end: DayNum,
  minLength = 1,
  extraLeave?: ReadonlySet<DayNum>,
): Break[] {
  const out: Break[] = [];
  let runStart: DayNum | null = null;
  for (let d = start; d <= end; d++) {
    const off = d < end && (model.info(d).isOff || !!extraLeave?.has(d));
    if (off && runStart === null) runStart = d;
    if (!off && runStart !== null) {
      if (d - runStart >= minLength) out.push(summariseRange(model, runStart, d, extraLeave));
      runStart = null;
    }
  }
  return out;
}

/** Length of the break that contains `day` if `day` were off (merging neighbours). */
export function breakIfOff(model: CalendarModel, day: DayNum): { start: DayNum; end: DayNum; length: number } {
  let s = day;
  let e = day + 1;
  while (model.info(s - 1).isOff) s--;
  while (model.info(e).isOff) e++;
  return { start: s, end: e, length: e - s };
}
