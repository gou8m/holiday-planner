"use client";

import clsx from "clsx";
import { RefreshCw, Sparkles, Undo2 } from "lucide-react";
import { useState } from "react";
import { DayPanel } from "@/components/DayPanel";
import { RecCard, useAddRecommendation } from "@/components/RecCard";
import { Badge, Button, Card, EmptyState, Field, fmt, Input, NumberInput, PageHeader, Select, Switch, useToast } from "@/components/ui";
import { MODE_LABEL } from "@/lib/defaults";
import { MONTH_SHORT, formatRange, toDay, yearEndExclusive, yearStart } from "@/lib/dates";
import type { OptimizerMode } from "@/lib/types";
import { useStore } from "@/lib/store";
import { useEngine, useOptimizer } from "@/lib/useEngine";

export default function OptimizerPage() {
  const store = useStore();
  const { prefs, rejectedRecs, selectedRecs } = store;
  const engine = useEngine();
  const { result } = useOptimizer(engine);
  const add = useAddRecommendation(engine);
  const toast = useToast();
  const [picked, setPicked] = useState<number | null>(null);
  const [showAlt, setShowAlt] = useState<string | null>(null);
  const setPrefs = (p: Partial<typeof prefs>) => store.set({ prefs: { ...prefs, ...p } });
  const y0 = yearStart(engine.year), span = yearEndExclusive(engine.year) - y0;
  const planKeys = new Set(result.plan.map((p) => p.key));
  const inPlan = (r: { leaveDates: string[] }) => r.leaveDates.every((d) => engine.model.info(toDay(d)).leave);

  function addAll() {
    let n = 0;
    for (const r of result.plan) if (!inPlan(r)) { store.addLeave({ start: r.leaveStart, end: r.leaveEnd, type: "annual", status: "planned", fromRecommendation: r.key, notes: r.title }); n++; }
    store.set({ selectedRecs: [] });
    toast(n ? `Added ${n} break${n > 1 ? "s" : ""} to your leave plan` : "Nothing new to add");
  }

  return (
    <>
      <PageHeader title="Smart leave optimizer" subtitle="Every possible leave combination is evaluated, then the best non-overlapping set is chosen for your budget."
        actions={<Button onClick={() => store.set({ selectedRecs: [], rejectedRecs: [] })}><RefreshCw size={15} /> Regenerate</Button>} />

      <div className="grid gap-5 lg:grid-cols-[320px_1fr]">
        <div className="space-y-4">
          <Card className="space-y-4 p-4">
            <Field label="Optimization mode" hint={MODE_LABEL[prefs.mode].help}>
              <Select value={prefs.mode} onChange={(e) => setPrefs({ mode: e.target.value as OptimizerMode })}>
                {(Object.keys(MODE_LABEL) as OptimizerMode[]).map((m) => <option key={m} value={m}>{MODE_LABEL[m].label}</option>)}
              </Select>
            </Field>
            <Field label="Leave budget (days)" hint={`You have ${fmt(engine.balance.remaining)} days left. Blank = use all.`}>
              <Input type="number" min={0} step={0.5} value={prefs.maxLeaveDays ?? ""} placeholder={String(Math.max(0, engine.balance.remaining))}
                onChange={(e) => setPrefs({ maxLeaveDays: e.target.value === "" ? null : Math.max(0, parseFloat(e.target.value) || 0) })} />
            </Field>
            <Field label="Minimum break length (days)"><NumberInput value={prefs.minBreakLength} min={1} max={30} step={1} onChange={(n) => setPrefs({ minBreakLength: n })} /></Field>
            <Switch checked={prefs.preferLongBreaks} onChange={(v) => setPrefs({ preferLongBreaks: v })} label="Prefer long breaks" description="Off = prefer several short breaks." />
            <Switch checked={prefs.allowMonFri} onChange={(v) => setPrefs({ allowMonFri: v })} label="Allow leave on Mon & Fri" />
            <Switch checked={prefs.allowPlainBridges} onChange={(v) => setPrefs({ allowPlainBridges: v })} label="Include plain weekend bridges" description="Also suggest breaks that involve no holiday." />
            <div>
              <p className="mb-2 text-sm font-medium">Avoid months</p>
              <div className="flex flex-wrap gap-1.5">
                {MONTH_SHORT.map((m, i) => {
                  const on = prefs.excludedMonths.includes(i);
                  return <button key={m} aria-pressed={on} onClick={() => setPrefs({ excludedMonths: on ? prefs.excludedMonths.filter((x) => x !== i) : [...prefs.excludedMonths, i] })}
                    className={clsx("rounded-full border px-2 py-1 text-xs font-medium", on ? "border-danger bg-dangersoft text-danger" : "border-line text-muted")}>{m}</button>;
                })}
              </div>
            </div>
            <ExcludedDates />
          </Card>
        </div>

        <div className="space-y-5">
          <Card className="p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-semibold">Best plan for your budget</h2>
                <p className="text-sm text-muted">
                  {result.plan.length ? <>{result.planDaysOff} days off from <b className="text-ink">{fmt(result.planCost)}</b> of {fmt(result.budget)} leave days · {result.plan.length} break{result.plan.length > 1 ? "s" : ""} · {result.candidateCount} options evaluated</> : "No qualifying breaks."}</p>
              </div>
              <Button variant="primary" disabled={!result.plan.length} onClick={addAll}><Sparkles size={15} /> Add all to plan</Button>
            </div>
            <div className="relative mt-4 h-8 rounded-lg bg-surface2" aria-hidden>
              {result.plan.map((p) => (
                <div key={p.key} title={`${p.title}: ${formatRange(p.start, p.end)}`} className="absolute top-1 h-6 rounded bg-accent/80"
                  style={{ left: `${Math.max(0, ((p.start - y0) / span) * 100)}%`, width: `${Math.max(0.8, ((p.end - p.start) / span) * 100)}%` }} />
              ))}
              {MONTH_SHORT.map((m, i) => <span key={m} className="absolute -bottom-5 text-[10px] text-muted" style={{ left: `${(i / 12) * 100}%` }}>{m}</span>)}
            </div>
            <div className="h-5" />
            {result.warnings.map((w) => <p key={w} className="mt-2 text-sm text-pending">{w}</p>)}
            {engine.issues.length > 0 && <p className="mt-2 text-sm text-pending">Holiday data is incomplete, so these results may be missing breaks.</p>}
            {result.conflicts.length > 0 && <p className="mt-2 text-sm text-danger">{result.conflicts.length} selection(s) could not be honoured (overlap or over budget).</p>}
          </Card>

          <div>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-semibold">All opportunities <span className="font-normal text-muted">({result.clusters.length})</span></h2>
              {selectedRecs.length > 0 && <Badge tone="indigo">{selectedRecs.length} selected</Badge>}
            </div>
            {result.clusters.length === 0 ? (
              <EmptyState icon={<Sparkles size={22} />} title="No opportunities found" body={engine.budget <= 0 ? "You have no leave budget. Set your entitlement in Settings or raise the budget." : "Nothing matches your filters. Lower the minimum break length or include weekend bridges."} />
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {result.clusters.slice(0, 30).map((c) => (
                  <div key={c.head.key}>
                    <RecCard rec={c.head} selected={selectedRecs.includes(c.head.key)} conflict={result.conflicts.includes(c.head.key)} inPlan={inPlan(c.head)}
                      alternatives={c.alternatives.length}
                      onView={() => setPicked(c.head.start)} onAdd={() => add(c.head)} onToggle={() => store.toggleSelected(c.head.key)} onReject={() => store.reject(c.head.key)} />
                    {planKeys.has(c.head.key) && <p className="mt-1 px-1 text-xs text-accent">✓ Part of the best overall plan</p>}
                    {c.alternatives.length > 0 && (
                      <button className="mt-1 px-1 text-xs text-muted underline" onClick={() => setShowAlt(showAlt === c.head.key ? null : c.head.key)}>{showAlt === c.head.key ? "Hide" : "Show"} alternatives</button>
                    )}
                    {showAlt === c.head.key && (
                      <ul className="mt-2 space-y-1 rounded-lg bg-surface2 p-2 text-xs">
                        {c.alternatives.slice(0, 6).map((a) => (
                          <li key={a.key} className="flex items-center justify-between gap-2">
                            <span>{formatRange(a.start, a.end)} · {a.totalDays} days / {fmt(a.cost)} leave</span>
                            <Button size="sm" variant="ghost" onClick={() => store.toggleSelected(a.key)}>{selectedRecs.includes(a.key) ? "Unselect" : "Select"}</Button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {rejectedRecs.length > 0 && (
            <Card className="p-4">
              <h3 className="mb-2 text-sm font-semibold">Rejected suggestions</h3>
              <ul className="space-y-1 text-sm">
                {rejectedRecs.map((k) => (
                  <li key={k} className="flex items-center justify-between"><span className="text-muted">{k.replace("_", " → ")}</span>
                    <Button size="sm" variant="ghost" onClick={() => store.unreject(k)}><Undo2 size={13} /> Restore</Button></li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>
      <DayPanel day={picked} onClose={() => setPicked(null)} engine={engine} />
    </>
  );
}

function ExcludedDates() {
  const { prefs, set } = useStore();
  const [d, setD] = useState("");
  return (
    <div>
      <p className="mb-2 text-sm font-medium">Avoid specific dates</p>
      <div className="flex gap-2"><Input type="date" value={d} onChange={(e) => setD(e.target.value)} aria-label="Date to avoid" />
        <Button disabled={!d} onClick={() => { set({ prefs: { ...prefs, excludedDates: [...new Set([...prefs.excludedDates, d])] } }); setD(""); }}>Add</Button></div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {prefs.excludedDates.map((x) => <button key={x} className="rounded-full bg-surface2 px-3 py-1 text-xs" onClick={() => set({ prefs: { ...prefs, excludedDates: prefs.excludedDates.filter((y) => y !== x) } })}>{x} ✕</button>)}
      </div>
    </div>
  );
}
