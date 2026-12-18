"use client";

import { FlaskConical, Save, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { Badge, Button, Card, EmptyState, Field, fmt, Input, PageHeader, Select, Switch, useToast } from "@/components/ui";
import { CalendarModel } from "@/lib/engine/model";
import { optimize } from "@/lib/engine/optimizer";
import { yearStats } from "@/lib/engine/stats";
import { formatRange, yearEndExclusive, yearStart } from "@/lib/dates";
import { useStore } from "@/lib/store";
import { useEngine } from "@/lib/useEngine";
import type { HolidayPolicy, PolicyType } from "@/lib/types";

const TYPES: { v: PolicyType; l: string }[] = [
  { v: "work", l: "Work-location holidays only" }, { v: "client", l: "Client holidays only" }, { v: "both", l: "Work + client" }, { v: "company", l: "Company calendar" }, { v: "custom", l: "Custom" },
];

export default function SimulatorPage() {
  const store = useStore();
  const engine = useEngine();
  const toast = useToast();
  const [alt, setAlt] = useState<HolidayPolicy>({ ...store.policy, type: store.policy.type === "both" ? "work" : "both", bothMode: "all", overrides: store.policy.overrides });
  const [name, setName] = useState("");
  const year = engine.year;

  const metrics = useMemo(() => {
    const run = (policy: HolidayPolicy) => {
      const model = new CalendarModel({ ...engine.model.input, policy });
      const stats = yearStats(model, year, store.entitlements[year]);
      const plan = optimize({ model, year, budget: engine.budget, prefs: { ...store.prefs, mode: "efficiency", minBreakLength: 1 } });
      const dates = new Set<string>();
      for (let d = yearStart(year); d < yearEndExclusive(year); d++) { const i = model.info(d); if (i.fullHoliday && i.scheduledWorking) dates.add(i.iso); }
      return { model, stats, plan, workdayHolidays: dates };
    };
    return { base: run(store.policy), alt: run(alt), saved: store.scenarios.map((s) => ({ s, ...run(s.policy) })) };
  }, [engine.model, engine.budget, store.policy, store.prefs, store.scenarios, store.entitlements, alt, year]);

  const extra = [...metrics.alt.workdayHolidays].filter((d) => !metrics.base.workdayHolidays.has(d)).sort();
  const lost = [...metrics.base.workdayHolidays].filter((d) => !metrics.alt.workdayHolidays.has(d));
  const newFree = metrics.alt.stats.freeLongWeekends.filter((b) => !metrics.base.stats.freeLongWeekends.some((x) => x.start === b.start && x.end === b.end));
  const row = (label: string, a: React.ReactNode, b: React.ReactNode, delta?: number) => (
    <tr className="border-t border-line"><td className="py-2 pr-3 text-muted">{label}</td><td className="py-2 pr-3 tabular-nums">{a}</td><td className="py-2 pr-3 font-medium tabular-nums">{b}</td>
      <td className="py-2 tabular-nums">{delta === undefined ? "" : <span className={delta > 0 ? "text-holiday" : delta < 0 ? "text-danger" : "text-muted"}>{delta > 0 ? "+" : ""}{fmt(delta)}</span>}</td></tr>
  );
  const B = metrics.base, A = metrics.alt;
  const bestB = B.plan.planDaysOff, bestA = A.plan.planDaysOff;

  return (
    <>
      <PageHeader title="What-if simulator" subtitle="Try a different holiday policy and see what would change. Simulations are not confirmed company benefits." />
      <div className="mb-5 rounded-3xl border border-pending/40 bg-pendingsoft p-3 text-sm">⚠ Simulation only – holidays shown here are not granted unless your employer confirms them.</div>

      <div className="grid gap-5 lg:grid-cols-[320px_1fr]">
        <Card className="space-y-4 p-4">
          <h2 className="font-semibold">Alternative policy</h2>
          <Field label="Calendar policy"><Select value={alt.type} onChange={(e) => setAlt({ ...alt, type: e.target.value as PolicyType })}>{TYPES.map((t) => <option key={t.v} value={t.v}>{t.l}</option>)}</Select></Field>
          {alt.type === "both" && <Field label="Scope"><Select value={alt.bothMode} onChange={(e) => setAlt({ ...alt, bothMode: e.target.value as "all" | "selected" })}><option value="all">All from both</option><option value="selected">Only selected</option></Select></Field>}
          {alt.type === "custom" && (
            <div className="space-y-1">{engine.calendars.map((c) => <Switch key={c.id} label={c.label} checked={alt.enabledCalendarIds.includes(c.id)} onChange={(v) => setAlt({ ...alt, enabledCalendarIds: v ? [...alt.enabledCalendarIds, c.id] : alt.enabledCalendarIds.filter((x) => x !== c.id) })} />)}</div>
          )}
          <Switch checked={alt.includeOptional} onChange={(v) => setAlt({ ...alt, includeOptional: v })} label="Include optional holidays" />
          <div className="flex gap-2"><Input placeholder="Scenario name" value={name} onChange={(e) => setName(e.target.value)} />
            <Button disabled={!name.trim()} onClick={() => { store.saveScenario({ name: name.trim(), policy: alt }); setName(""); toast("Scenario saved"); }}><Save size={14} /></Button></div>
        </Card>

        <div className="space-y-5">
          <Card className="p-5">
            <div className="mb-3 flex items-center gap-2"><Badge tone="amber">Simulation</Badge><h2 className="font-semibold">Current vs alternative ({year})</h2></div>
            <div className="overflow-x-auto"><table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-muted"><th className="pb-2">Metric</th><th className="pb-2">Current</th><th className="pb-2">Alternative</th><th className="pb-2">Change</th></tr></thead>
              <tbody>
                {row("Eligible holidays", B.stats.eligibleHolidayDates, A.stats.eligibleHolidayDates, A.stats.eligibleHolidayDates - B.stats.eligibleHolidayDates)}
                {row("…on working days (saves leave)", B.stats.eligibleOnWorkdays, A.stats.eligibleOnWorkdays, A.stats.eligibleOnWorkdays - B.stats.eligibleOnWorkdays)}
                {row("Long weekends needing no leave", B.stats.freeLongWeekends.length, A.stats.freeLongWeekends.length, A.stats.freeLongWeekends.length - B.stats.freeLongWeekends.length)}
                {row("Longest break (days)", B.stats.longestBreak?.length ?? 0, A.stats.longestBreak?.length ?? 0, (A.stats.longestBreak?.length ?? 0) - (B.stats.longestBreak?.length ?? 0))}
                {row(`Best plan with ${fmt(engine.budget)} leave days (days off)`, bestB, bestA, bestA - bestB)}
                {row("…leave actually needed", fmt(B.plan.planCost), fmt(A.plan.planCost), A.plan.planCost - B.plan.planCost)}
              </tbody></table></div>
            <p className="mt-4 text-sm">
              Potential leave savings: <b>{extra.length}</b> working day{extra.length === 1 ? "" : "s"} that would become holidays{lost.length ? <>, and <b className="text-danger">{lost.length}</b> that would stop being holidays</> : ""}.
            </p>
            {extra.length > 0 && <p className="mt-1 text-xs text-muted">Additional: {extra.slice(0, 12).join(", ")}{extra.length > 12 ? "…" : ""}</p>}
            {newFree.length > 0 && <div className="mt-3"><p className="text-sm font-medium">New long weekends</p><ul className="mt-1 text-sm text-muted">{newFree.map((b) => <li key={b.start}>{formatRange(b.start, b.end, true)} · {b.length} days · no leave</li>)}</ul></div>}
          </Card>

          <div>
            <h2 className="mb-3 font-semibold">Saved scenarios</h2>
            {metrics.saved.length === 0 ? <EmptyState icon={<FlaskConical size={20} />} title="No saved scenarios" body="Save the alternative above to compare several policies side by side." /> : (
              <Card className="overflow-x-auto p-4"><table className="w-full text-sm">
                <thead><tr className="text-left text-xs text-muted"><th className="pb-2">Scenario</th><th className="pb-2">Holidays</th><th className="pb-2">Longest</th><th className="pb-2">Free long wknds</th><th className="pb-2">Best plan</th><th /></tr></thead>
                <tbody>
                  <tr className="border-t border-line"><td className="py-2">Current policy</td><td>{B.stats.eligibleHolidayDates}</td><td>{B.stats.longestBreak?.length ?? 0}</td><td>{B.stats.freeLongWeekends.length}</td><td>{bestB} days</td><td /></tr>
                  {metrics.saved.map((m) => (
                    <tr key={m.s.id} className="border-t border-line"><td className="py-2">{m.s.name} <Badge tone="amber">sim</Badge></td><td>{m.stats.eligibleHolidayDates}</td><td>{m.stats.longestBreak?.length ?? 0}</td><td>{m.stats.freeLongWeekends.length}</td><td>{m.plan.planDaysOff} days</td>
                      <td className="flex gap-1 py-1.5"><Button size="sm" variant="ghost" onClick={() => setAlt(m.s.policy)}>Load</Button><Button size="sm" variant="ghost" aria-label="Delete" onClick={() => store.removeScenario(m.s.id)}><Trash2 size={13} /></Button></td></tr>
                  ))}
                </tbody></table></Card>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
