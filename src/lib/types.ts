import type { ISODate } from "./dates";

/* ------------------------------------------------------------------ */
/* Holiday data                                                        */
/* ------------------------------------------------------------------ */

export type HolidayCategory =
  | "national"
  | "state"
  | "regional"
  | "religious"
  | "optional"
  | "bank"
  | "company"
  | "custom"
  | "observance";

export const CATEGORY_LABEL: Record<HolidayCategory, string> = {
  national: "National public holiday",
  state: "State public holiday",
  regional: "Regional holiday",
  religious: "Religious holiday",
  optional: "Optional / floating holiday",
  bank: "Bank holiday",
  company: "Company holiday",
  custom: "Custom holiday",
  observance: "Observance (not a day off)",
};

/** How trustworthy the date is. */
export type Verification = "confirmed" | "estimated" | "awaiting" | "manual";
/** Who published the information. */
export type SourceType = "official" | "provider" | "user";

/** A holiday as produced by a provider, before it is bound to a user calendar. */
export interface RawHoliday {
  /** Stable id within the provider output, e.g. "nager:DE:2027-01-01:new-years-day" */
  key: string;
  name: string;
  localName?: string;
  /** Original (statutory) date. */
  date: ISODate;
  /** Observed / substitute date when different from `date`. */
  observedDate?: ISODate;
  country: string;
  /** ISO 3166-2 region codes the holiday applies to; null = nationwide. */
  regions: string[] | null;
  category: HolidayCategory;
  mandatory: boolean;
  halfDay?: boolean;
  verification: Verification;
  sourceType: SourceType;
  source: string;
  sourceUrl?: string;
  notes?: string;
}

export type ProviderStatus = "ok" | "partial" | "failed" | "empty";

export interface ProviderResult {
  country: string;
  year: number;
  provider: string;
  status: ProviderStatus;
  holidays: RawHoliday[];
  warnings: string[];
  fetchedAt: string;
}

/* ------------------------------------------------------------------ */
/* Calendars bound to a user                                           */
/* ------------------------------------------------------------------ */

export type CalendarRole = "work" | "client" | "company";

export interface CalendarRef {
  /** e.g. "work:IN:IN-TG", "client:GB:GB-ENG", "company:default" */
  id: string;
  role: CalendarRole;
  country: string;
  region?: string;
  label: string;
}

/** A holiday bound to a calendar. This is what the engine works with. */
export interface Holiday extends RawHoliday {
  id: string;
  calendarId: string;
  year: number;
}

export interface CalendarDataIssue {
  calendarId: string;
  country: string;
  year: number;
  severity: "warning" | "error";
  message: string;
}

/* ------------------------------------------------------------------ */
/* User configuration                                                  */
/* ------------------------------------------------------------------ */

export type PolicyType = "work" | "client" | "both" | "company" | "custom";

export interface HolidayOverride {
  /** undefined = follow policy default */
  eligible?: boolean;
  name?: string;
  observedDate?: ISODate | null;
  halfDay?: boolean;
}

export interface HolidayPolicy {
  type: PolicyType;
  /** For "both": all holidays from both calendars, or only individually selected ones. */
  bothMode: "all" | "selected";
  /** For "custom": calendars that are in scope. For "company": ignored (company calendars always). */
  enabledCalendarIds: string[];
  /** Observances are never a day off unless explicitly overridden. This lets users opt in en masse. */
  includeOptional: boolean;
  /** Leave consumption rules */
  weekendsConsumeLeave: boolean;
  holidaysConsumeLeave: boolean;
  overrides: Record<string, HolidayOverride>;
}

export interface WorkSchedule {
  /** index 0 = Sunday … 6 = Saturday */
  workingDays: boolean[];
  hoursPerDay?: number;
}

export interface ShutdownPeriod {
  id: string;
  name: string;
  start: ISODate;
  /** inclusive */
  end: ISODate;
}

export type LeaveStatus = "planned" | "pending" | "approved";
export type LeaveType = "annual" | "optional" | "sick" | "unpaid" | "other";

export interface LeaveEntry {
  id: string;
  start: ISODate;
  /** inclusive */
  end: ISODate;
  type: LeaveType;
  status: LeaveStatus;
  notes?: string;
  /** set when created from an optimizer recommendation */
  fromRecommendation?: string;
}

export interface PersonalEvent {
  id: string;
  title: string;
  start: ISODate;
  end: ISODate;
  notes?: string;
}

export interface YearEntitlement {
  entitled: number;
  carriedForward: number;
  /** Leave already used outside of what is tracked in this app. */
  openingUsed: number;
  /** Optional / floating holidays granted. */
  optionalDays: number;
}

export type OptimizerMode =
  | "max-consecutive"
  | "min-leave"
  | "efficiency"
  | "balanced"
  | "long-weekends"
  | "custom-budget";

export interface PlanningPrefs {
  mode: OptimizerMode;
  /** User-chosen cap on leave days (also capped by remaining balance). null = use remaining balance */
  maxLeaveDays: number | null;
  preferLongBreaks: boolean;
  minBreakLength: number;
  allowMonFri: boolean;
  includeOptional: boolean;
  excludedMonths: number[]; // 0-11
  excludedDates: ISODate[];
  /** also allow breaks that only bridge a weekend (no holiday involved) */
  allowPlainBridges: boolean;
}

export interface LocationRef {
  country: string;
  region?: string;
  city?: string;
}

export interface ClientRef extends LocationRef {
  label?: string;
  primary: boolean;
}

export interface Scenario {
  id: string;
  name: string;
  createdAt: string;
  policy: HolidayPolicy;
  note?: string;
}
