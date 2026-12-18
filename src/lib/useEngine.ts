"use client";

import { useEffect, useMemo } from "react";
import { buildCalendars, bindHolidays, COMPANY_CALENDAR } from "./holidays/bind";
import { collectIssues, resultKey } from "./holidays/issues";
import { useHolidayData } from "./holidays/service";
import { CalendarModel } from "./engine/model";
import { optimize, type OptimizerResult } from "./engine/optimizer";
import { optimizationScore, yearStats } from "./engine/stats";
import { computeBalance } from "./engine/balance";
import { useStore } from "./store";
import { DEFAULT_ENTITLEMENT } from "./defaults";
import type { CalendarRef, Holiday, HolidayPolicy, LeaveEntry } from "./types";

/** Build the per-user calendar list (work, client, company + user-created). */
export function useCalendars(): CalendarRef[] {
  const work = useStore((s) => s.work);
  const clients = useStore((s) => s.clients);
  const extra = useStore((s) => s.extraCalendars);
  return useMemo(() => {
    const base = buildCalendars(work, clients);
    const hasCompany = extra.some((c) => c.id === COMPANY_CALENDAR.id);
    return [...base, ...(hasCompany ? [] : [COMPANY_CALENDAR]), ...extra];
  }, [work, clients, extra]);
}

/** Load provider data for every country/year we need. */
export function useHolidayLoader(year: number) {
  const calendars = useCalendars();
  const load = useHolidayData((s) => s.load);
  const countries = useMemo(
    () => [...new Set(calendars.filter((c) => c.role !== "company" && c.country !== "XX").map((c) => c.country))],
    [calendars],
  );
  useEffect(() => {
    for (const c of countries) for (const y of [year - 1, year, year + 1]) void load(c, y);
  }, [countries, year, load]);
}

export interface Engine {
  year: number;
  calendars: CalendarRef[];
  holidays: Holiday[];
  model: CalendarModel;
  policy: HolidayPolicy;
  stats: ReturnType<typeof yearStats>;
  balance: ReturnType<typeof computeBalance>;
  issues: ReturnType<typeof collectIssues>;
  loading: boolean;
  /** budget the optimizer may spend */
  budget: number;
}

export function useEngine(opts: { policy?: HolidayPolicy; leave?: LeaveEntry[]; year?: number } = {}): Engine {
  const s = useStore();
  const year = opts.year ?? s.year;
  const calendars = useCalendars();
  useHolidayLoader(year);
  const results = useHolidayData((d) => d.results);
  const stale = useHolidayData((d) => d.stale);
  const loadingMap = useHolidayData((d) => d.loading);
  const policy = opts.policy ?? s.policy;
  const leave = opts.leave ?? s.leave;

  const holidays = useMemo(() => {
    const out: Holiday[] = [];
    for (const cal of calendars) {
      if (cal.role === "company" || cal.country === "XX") continue;
      const rs = [year - 1, year, year + 1].map((y) => results[resultKey(cal.country, y)]).filter(Boolean);
      out.push(...bindHolidays(cal, rs));
    }
    return [...out, ...s.customHolidays];
  }, [calendars, results, year, s.customHolidays]);

  const model = useMemo(
    () => new CalendarModel({ holidays, calendars, policy, schedule: s.schedule, shutdowns: s.shutdowns, leave, events: s.events }),
    [holidays, calendars, policy, s.schedule, s.shutdowns, leave, s.events],
  );

  const ent = s.entitlements[year] ?? DEFAULT_ENTITLEMENT;
  const stats = useMemo(() => yearStats(model, year, ent), [model, year, ent]);
  const balance = stats.balance;
  const issues = useMemo(
    () => collectIssues(calendars, results, [year - 1, year, year + 1].filter((y) => y === year), { staleKeys: new Set(Object.keys(stale)) }),
    [calendars, results, year, stale],
  );
  const loading = Object.keys(loadingMap).length > 0;
  const cap = s.prefs.maxLeaveDays ?? Infinity;
  const budget = Math.max(0, Math.min(cap, balance.remaining));
  return { year, calendars, holidays, model, policy, stats, balance, issues, loading, budget };
}

export function useOptimizer(engine: Engine): { result: OptimizerResult; score: ReturnType<typeof optimizationScore> } {
  const prefs = useStore((s) => s.prefs);
  const rejected = useStore((s) => s.rejectedRecs);
  const selected = useStore((s) => s.selectedRecs);
  return useMemo(() => {
    const prefsEff = { ...prefs, includeOptional: prefs.includeOptional };
    const result = optimize({
      model: engine.model,
      year: engine.year,
      budget: engine.balance.remaining,
      prefs: prefsEff,
      rejected: new Set(rejected),
      selected,
    });
    const score = optimizationScore(engine.model, engine.year, prefsEff);
    return { result, score };
  }, [engine.model, engine.year, engine.balance.remaining, prefs, rejected, selected]);
}
