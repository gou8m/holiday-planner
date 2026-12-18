import { DEFAULT_POLICY, DEFAULT_PREFS, DEFAULT_SCHEDULE } from "@/lib/defaults";
import { CalendarModel, type ModelInput } from "@/lib/engine/model";
import type { CalendarRef, Holiday, HolidayPolicy, LeaveEntry, PlanningPrefs, WorkSchedule } from "@/lib/types";

export const WORK_CAL: CalendarRef = { id: "work:IN:IN-TG", role: "work", country: "IN", region: "IN-TG", label: "Telangana, India (work location)" };
export const CLIENT_CAL: CalendarRef = { id: "client:GB:GB-ENG", role: "client", country: "GB", region: "GB-ENG", label: "England, United Kingdom (client)" };
export const COMPANY_CAL: CalendarRef = { id: "company:default", role: "company", country: "XX", label: "Company calendar" };

let n = 0;
export function hol(cal: CalendarRef, date: string, name: string, extra: Partial<Holiday> = {}): Holiday {
  n++;
  return {
    key: `t:${n}`,
    id: `${cal.id}|t:${n}`,
    calendarId: cal.id,
    name,
    date,
    country: cal.country,
    regions: null,
    category: "national",
    mandatory: true,
    verification: "confirmed",
    sourceType: "provider",
    source: "test fixture",
    year: Number(date.slice(0, 4)),
    ...extra,
  };
}

export function leave(start: string, end: string, extra: Partial<LeaveEntry> = {}): LeaveEntry {
  n++;
  return { id: `l${n}`, start, end, type: "annual", status: "approved", ...extra };
}

export function model(over: Omit<Partial<ModelInput>, "policy" | "schedule"> & { policy?: Partial<HolidayPolicy>; schedule?: Partial<WorkSchedule> } = {}) {
  return new CalendarModel({
    holidays: over.holidays ?? [],
    calendars: over.calendars ?? [WORK_CAL, CLIENT_CAL],
    policy: { ...DEFAULT_POLICY, ...over.policy },
    schedule: { ...DEFAULT_SCHEDULE, ...over.schedule },
    shutdowns: over.shutdowns ?? [],
    leave: over.leave ?? [],
    events: over.events ?? [],
  });
}

export const prefs = (o: Partial<PlanningPrefs> = {}): PlanningPrefs => ({ ...DEFAULT_PREFS, minBreakLength: 1, ...o });
