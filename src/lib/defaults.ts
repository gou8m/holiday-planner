import type { HolidayPolicy, PlanningPrefs, WorkSchedule, YearEntitlement } from "./types";

export const DEFAULT_POLICY: HolidayPolicy = {
  type: "work",
  bothMode: "all",
  enabledCalendarIds: [],
  includeOptional: false,
  weekendsConsumeLeave: false,
  holidaysConsumeLeave: false,
  overrides: {},
};

export const DEFAULT_SCHEDULE: WorkSchedule = {
  workingDays: [false, true, true, true, true, true, false],
  hoursPerDay: 8,
};

export const DEFAULT_PREFS: PlanningPrefs = {
  mode: "efficiency",
  maxLeaveDays: null,
  preferLongBreaks: true,
  minBreakLength: 4,
  allowMonFri: true,
  includeOptional: false,
  excludedMonths: [],
  excludedDates: [],
  allowPlainBridges: false,
};

export const DEFAULT_ENTITLEMENT: YearEntitlement = {
  entitled: 0,
  carriedForward: 0,
  openingUsed: 0,
  optionalDays: 0,
};

export const MODE_LABEL: Record<PlanningPrefs["mode"], { label: string; help: string }> = {
  "max-consecutive": { label: "Maximum consecutive days", help: "Favours the longest possible breaks." },
  "min-leave": { label: "Minimum leave usage", help: "Only suggests breaks costing 1–2 leave days with a very high payoff." },
  efficiency: { label: "Best leave efficiency", help: "Maximises days off gained per leave day spent." },
  balanced: { label: "Balanced across the year", help: "Splits your budget across the four quarters." },
  "long-weekends": { label: "Long weekends", help: "3–5 day breaks costing at most one leave day." },
  "custom-budget": { label: "Custom leave budget", help: "Maximises total days gained within the budget you set." },
};
