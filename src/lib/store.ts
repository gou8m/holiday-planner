"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { DEFAULT_ENTITLEMENT, DEFAULT_POLICY, DEFAULT_PREFS, DEFAULT_SCHEDULE } from "./defaults";
import { todayISO } from "./dates";
import type {
  CalendarRef,
  ClientRef,
  Holiday,
  HolidayOverride,
  HolidayPolicy,
  LeaveEntry,
  LocationRef,
  PersonalEvent,
  PlanningPrefs,
  Scenario,
  ShutdownPeriod,
  WorkSchedule,
  YearEntitlement,
} from "./types";

export type Theme = "light" | "dark" | "system";

export interface PersistedState {
  onboarded: boolean;
  name: string;
  timezone: string;
  year: number;
  work: LocationRef[];
  clients: ClientRef[];
  policy: HolidayPolicy;
  schedule: WorkSchedule;
  shutdowns: ShutdownPeriod[];
  entitlements: Record<number, YearEntitlement>;
  prefs: PlanningPrefs;
  leave: LeaveEntry[];
  events: PersonalEvent[];
  /** user-created calendars (company calendar, regional state calendars, imports) */
  extraCalendars: CalendarRef[];
  customHolidays: Holiday[];
  rejectedRecs: string[];
  selectedRecs: string[];
  scenarios: Scenario[];
  reminders: { enabled: boolean; daysBefore: number; lastNotified: Record<string, string> };
  theme: Theme;
}

interface Actions {
  set: (patch: Partial<PersistedState>) => void;
  setPolicy: (p: Partial<HolidayPolicy>) => void;
  setOverride: (holidayId: string, o: HolidayOverride | null) => void;
  setEntitlement: (year: number, e: Partial<YearEntitlement>) => void;
  addLeave: (l: Omit<LeaveEntry, "id">) => LeaveEntry;
  updateLeave: (id: string, patch: Partial<LeaveEntry>) => void;
  removeLeave: (id: string) => void;
  addEvent: (e: Omit<PersonalEvent, "id">) => void;
  removeEvent: (id: string) => void;
  addShutdown: (s: Omit<ShutdownPeriod, "id">) => void;
  removeShutdown: (id: string) => void;
  addExtraCalendar: (c: CalendarRef) => void;
  removeExtraCalendar: (id: string) => void;
  addCustomHolidays: (h: Holiday[]) => void;
  removeCustomHoliday: (id: string) => void;
  toggleSelected: (key: string) => void;
  reject: (key: string) => void;
  unreject: (key: string) => void;
  saveScenario: (s: Omit<Scenario, "id" | "createdAt">) => void;
  removeScenario: (id: string) => void;
  reset: () => void;
}

export const uid = () => (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`);

const detectTz = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
};

function initial(): PersistedState {
  const tz = detectTz();
  return {
    onboarded: false,
    name: "",
    timezone: tz,
    year: Number(todayISO(tz).slice(0, 4)),
    work: [],
    clients: [],
    policy: DEFAULT_POLICY,
    schedule: DEFAULT_SCHEDULE,
    shutdowns: [],
    entitlements: {},
    prefs: DEFAULT_PREFS,
    leave: [],
    events: [],
    extraCalendars: [],
    customHolidays: [],
    rejectedRecs: [],
    selectedRecs: [],
    scenarios: [],
    reminders: { enabled: false, daysBefore: 2, lastNotified: {} },
    theme: "system",
  };
}

export const useStore = create<PersistedState & Actions & { hydrated: boolean }>()(
  persist(
    (set, get) => ({
      ...initial(),
      hydrated: false,
      set: (patch) => set(patch),
      setPolicy: (p) => set({ policy: { ...get().policy, ...p } }),
      setOverride: (id, o) => {
        const overrides = { ...get().policy.overrides };
        if (o === null || Object.keys(o).length === 0) delete overrides[id];
        else overrides[id] = o;
        set({ policy: { ...get().policy, overrides } });
      },
      setEntitlement: (year, e) =>
        set({ entitlements: { ...get().entitlements, [year]: { ...DEFAULT_ENTITLEMENT, ...get().entitlements[year], ...e } } }),
      addLeave: (l) => {
        const entry = { ...l, id: uid() };
        set({ leave: [...get().leave, entry] });
        return entry;
      },
      updateLeave: (id, patch) => set({ leave: get().leave.map((l) => (l.id === id ? { ...l, ...patch } : l)) }),
      removeLeave: (id) => set({ leave: get().leave.filter((l) => l.id !== id) }),
      addEvent: (e) => set({ events: [...get().events, { ...e, id: uid() }] }),
      removeEvent: (id) => set({ events: get().events.filter((e) => e.id !== id) }),
      addShutdown: (s) => set({ shutdowns: [...get().shutdowns, { ...s, id: uid() }] }),
      removeShutdown: (id) => set({ shutdowns: get().shutdowns.filter((s) => s.id !== id) }),
      addExtraCalendar: (c) => set({ extraCalendars: [...get().extraCalendars.filter((x) => x.id !== c.id), c] }),
      removeExtraCalendar: (id) =>
        set({
          extraCalendars: get().extraCalendars.filter((c) => c.id !== id),
          customHolidays: get().customHolidays.filter((h) => h.calendarId !== id),
        }),
      addCustomHolidays: (h) => {
        const existing = new Set(get().customHolidays.map((x) => `${x.calendarId}|${x.date}|${x.name}`));
        const fresh = h.filter((x) => !existing.has(`${x.calendarId}|${x.date}|${x.name}`));
        set({ customHolidays: [...get().customHolidays, ...fresh] });
      },
      removeCustomHoliday: (id) => set({ customHolidays: get().customHolidays.filter((h) => h.id !== id) }),
      toggleSelected: (key) => {
        const s = get().selectedRecs;
        set({ selectedRecs: s.includes(key) ? s.filter((k) => k !== key) : [...s, key] });
      },
      reject: (key) => set({ rejectedRecs: [...new Set([...get().rejectedRecs, key])], selectedRecs: get().selectedRecs.filter((k) => k !== key) }),
      unreject: (key) => set({ rejectedRecs: get().rejectedRecs.filter((k) => k !== key) }),
      saveScenario: (s) => set({ scenarios: [...get().scenarios, { ...s, id: uid(), createdAt: new Date().toISOString() }] }),
      removeScenario: (id) => set({ scenarios: get().scenarios.filter((s) => s.id !== id) }),
      reset: () => set({ ...initial(), onboarded: false }),
    }),
    {
      name: "holidaywise:v1",
      version: 1,
      partialize: (s) => {
        const { hydrated, ...rest } = s;
        void hydrated;
        // functions are dropped by JSON; keep only data
        return Object.fromEntries(Object.entries(rest).filter(([, v]) => typeof v !== "function")) as unknown as PersistedState;
      },
    },
  ),
);
