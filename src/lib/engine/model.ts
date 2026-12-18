import {
  type DayNum,
  type ISODate,
  fromDay,
  toDay,
  weekdayOf,
  yearOf,
} from "../dates";
import type {
  CalendarRef,
  Holiday,
  HolidayPolicy,
  LeaveEntry,
  PersonalEvent,
  ShutdownPeriod,
  WorkSchedule,
} from "../types";
import { type EffectiveHoliday, evaluateAll } from "./eligibility";

export interface DayInfo {
  day: DayNum;
  iso: ISODate;
  weekday: number;
  /** The employee's schedule says this is a normal working day. */
  scheduledWorking: boolean;
  /** Eligible holidays (any category) whose effective date is this day. */
  eligible: EffectiveHoliday[];
  /** Holidays that fall here but do not apply to the user. */
  ineligible: EffectiveHoliday[];
  /** At least one eligible full-day holiday. */
  fullHoliday: boolean;
  /** Eligible half-day holiday and no full-day one. */
  halfHoliday: boolean;
  shutdown?: ShutdownPeriod;
  leave?: LeaveEntry;
  events: PersonalEvent[];
  /** Off without applying for leave (weekend / holiday / shutdown). */
  baseOff: boolean;
  /** Off for any reason incl. leave already booked. */
  isOff: boolean;
  /** Leave days that would be deducted if leave covered this day (0 for free days). */
  chargeIfLeave: number;
}

export interface ModelInput {
  holidays: Holiday[];
  calendars: CalendarRef[];
  policy: HolidayPolicy;
  schedule: WorkSchedule;
  shutdowns: ShutdownPeriod[];
  /** planned, pending and approved leave. Rejected suggestions must NOT be passed in. */
  leave: LeaveEntry[];
  events?: PersonalEvent[];
}

const STATUS_RANK = { approved: 3, pending: 2, planned: 1 } as const;

/**
 * The single source of truth for "what is each date?". UI, balance engine and
 * optimizer all consume this, so a date can never be classified two different ways.
 */
export class CalendarModel {
  readonly evaluated: EffectiveHoliday[];
  private byDay = new Map<DayNum, { eligible: EffectiveHoliday[]; ineligible: EffectiveHoliday[] }>();
  private leaveByDay = new Map<DayNum, LeaveEntry>();
  private eventsByDay = new Map<DayNum, PersonalEvent[]>();
  private shutdownDays = new Map<DayNum, ShutdownPeriod>();
  private cache = new Map<DayNum, DayInfo>();

  constructor(readonly input: ModelInput) {
    this.evaluated = evaluateAll(input.holidays, input.calendars, input.policy);
    for (const e of this.evaluated) {
      const d = toDay(e.effectiveDate);
      let slot = this.byDay.get(d);
      if (!slot) this.byDay.set(d, (slot = { eligible: [], ineligible: [] }));
      (e.eligible ? slot.eligible : slot.ineligible).push(e);
    }
    for (const sd of input.shutdowns) {
      const a = toDay(sd.start);
      const b = toDay(sd.end);
      for (let d = a; d <= b; d++) this.shutdownDays.set(d, sd);
    }
    // Overlapping/duplicate leave entries: a day is covered once; the strongest status wins.
    for (const l of input.leave) {
      const a = toDay(l.start);
      const b = toDay(l.end);
      for (let d = a; d <= b; d++) {
        const cur = this.leaveByDay.get(d);
        if (!cur || STATUS_RANK[l.status] > STATUS_RANK[cur.status]) this.leaveByDay.set(d, l);
      }
    }
    for (const ev of input.events ?? []) {
      const a = toDay(ev.start);
      const b = toDay(ev.end);
      for (let d = a; d <= b; d++) {
        const arr = this.eventsByDay.get(d) ?? [];
        arr.push(ev);
        this.eventsByDay.set(d, arr);
      }
    }
  }

  /** Every day that is covered by at least one leave entry (deduplicated). */
  leaveDayNums(): DayNum[] {
    return [...this.leaveByDay.keys()].sort((a, b) => a - b);
  }

  isScheduledWorking(day: DayNum): boolean {
    return this.input.schedule.workingDays[weekdayOf(day)] === true;
  }

  info(day: DayNum): DayInfo {
    const hit = this.cache.get(day);
    if (hit) return hit;
    const slot = this.byDay.get(day);
    const eligible = slot?.eligible ?? [];
    const ineligible = slot?.ineligible ?? [];
    const scheduledWorking = this.isScheduledWorking(day);
    const fullHoliday = eligible.some((h) => !h.halfDay);
    const halfHoliday = !fullHoliday && eligible.some((h) => h.halfDay);
    const shutdown = this.shutdownDays.get(day);
    const leave = this.leaveByDay.get(day);
    const baseOff = !scheduledWorking || fullHoliday || !!shutdown;
    const { policy } = this.input;

    let chargeIfLeave: number;
    if (shutdown) chargeIfLeave = 0;
    else if (!scheduledWorking) chargeIfLeave = policy.weekendsConsumeLeave ? 1 : 0;
    else if (fullHoliday) chargeIfLeave = policy.holidaysConsumeLeave ? 1 : 0;
    else if (halfHoliday) chargeIfLeave = 0.5;
    else chargeIfLeave = 1;

    const info: DayInfo = {
      day,
      iso: fromDay(day),
      weekday: weekdayOf(day),
      scheduledWorking,
      eligible,
      ineligible,
      fullHoliday,
      halfHoliday,
      shutdown,
      leave,
      events: this.eventsByDay.get(day) ?? [],
      baseOff,
      isOff: baseOff || !!leave,
      chargeIfLeave,
    };
    this.cache.set(day, info);
    return info;
  }

  /** Leave days deducted for a given day of existing leave (0 if no leave / free). */
  chargedFor(day: DayNum): { annual: number; optional: number; other: number } {
    const i = this.info(day);
    if (!i.leave) return { annual: 0, optional: 0, other: 0 };
    const c = i.chargeIfLeave;
    if (i.leave.type === "annual") return { annual: c, optional: 0, other: 0 };
    if (i.leave.type === "optional") return { annual: 0, optional: c, other: 0 };
    return { annual: 0, optional: 0, other: c };
  }

  /** Is a day inside the same calendar year as `year`? helper for year-scoped iteration. */
  static yearOfDay(d: DayNum) {
    return yearOf(d);
  }
}
