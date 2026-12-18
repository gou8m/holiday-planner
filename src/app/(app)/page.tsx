"use client";

import Link from "next/link";
import { ArrowRight, CalendarCheck, Gauge, Plane, Sparkles, Sun, Wallet } from "lucide-react";
import { useMemo, useState } from "react";
import { ALL_LAYERS, LEGEND, YearView } from "@/components/CalendarViews";
import { DayPanel } from "@/components/DayPanel";
import { Waves } from "@/components/Liquid";
import { RecCard, useAddRecommendation } from "@/components/RecCard";
import { Badge, Button, Card, EmptyState, fmt, Skeleton, Tip } from "@/components/ui";
import { countryName, regionName } from "@/lib/countries";
import { type DayNum, formatDay, formatRange, toDay, todayISO } from "@/lib/dates";
import { useStore } from "@/lib/store";
import { useEngine, useOptimizer } from "@/lib/useEngine";
import { toDay as td } from "@/lib/dates";

const POLICY_LABEL = { work: "Work-location holidays", client: "Client holidays", both: "Work + client holidays", company: "Company calendar", custom: "Custom policy" } as const;

function Stat({ icon, label, value, sub, tip }: { icon: React.ReactNode; label: string; value: React.ReactNode; sub?: string; tip?: string }) {
  return (
    <Card className="flex flex-col items-center p-5 text-center">
      <div className="mb-2 flex items-center gap-2 text-xs font-medium text-muted"><span className="text-accent">{icon}</span>{tip ? <Tip text={tip}>{label}</Tip> : label}</div>
      <div className="text-2xl font-semibold tabular-nums tracking-tight">{value}</div>
      {sub && <div className="mt-0.5 text-xs text-muted">{sub}</div>}
    </Card>
  );
}

export default function Dashboard() {
  const store = useStore();
  const engine = useEngine();
  const { result, score } = useOptimizer(engine);
  const add = useAddRecommendation(engine);
  const [picked, setPicked] = useState<DayNum | null>(null);
  const today = toDay(todayISO(store.timezone));
  const { stats, balance } = engine;
  const work = store.work[0];
  const client = store.clients.find((c) => c.primary) ?? store.clients[0];
  const suggested = useMemo(() => new Set(result.plan.flatMap((p) => p.leaveDates.map(td))), [result]);
  const upcoming = engine.model.evaluated
    .filter((e) => e.eligible && toDay(e.effectiveDate) >= today)
    .sort((a, b) => a.effectiveDate.localeCompare(b.effectiveDate))
    .slice(0, 5);
  const noData = engine.holidays.length === 0 && !engine.loading;
  const ready = !engine.loading || engine.holidays.length > 0;

  return (
    <>
      <Card className="relative mb-6 overflow-hidden px-6 pb-20 pt-8 text-center">
        <h1 className="text-gradient text-3xl font-semibold tracking-tight md:text-4xl">{store.name ? `Hi ${store.name.split(" ")[0]}, here’s ${engine.year}` : `Your ${engine.year} at a glance`}</h1>
        <p className="mx-auto mt-2 max-w-md text-sm text-muted">Everything below is calculated from your real calendar, policy and leave.</p>
        <div className="mt-5 flex flex-wrap justify-center gap-2.5 text-sm">
          <Badge tone="neutral" className="!px-4 !py-1.5 !text-sm">Working in <b>{work ? [regionName(work.country, work.region), countryName(work.country)].filter((x) => x && x !== "Other").join(", ") : "—"}</b></Badge>
          <Badge tone="neutral" className="!px-4 !py-1.5 !text-sm">Client <b>{client ? countryName(client.country) : "None"}</b></Badge>
          <Badge tone="indigo" className="!px-4 !py-1.5 !text-sm">{POLICY_LABEL[store.policy.type]}</Badge>
          <Badge tone={balance.overdrawn ? "red" : "green"} className="!px-4 !py-1.5 !text-sm">Leave left <b>{fmt(balance.remaining)} days</b></Badge>
        </div>
        <div className="mt-6 flex justify-center"><Link href="/optimizer"><Button variant="primary"><Sparkles size={16} /> Find best breaks</Button></Link></div>
        <Waves />
      </Card>

      {!ready ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-24" />)}</div>
      ) : (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat icon={<Sun size={15} />} label="Eligible holidays" value={stats.eligibleHolidayDates} sub={`${stats.eligibleOnWorkdays} on working days${stats.halfDayHolidays ? ` · ${stats.halfDayHolidays} half-day` : ""}`} tip="Distinct dates that are a day off under your policy. Duplicates across calendars count once." />
          <Stat icon={<CalendarCheck size={15} />} label="Weekend days off" value={stats.weekendDays} sub="from your work schedule" />
          <Stat icon={<Wallet size={15} />} label="Leave available" value={fmt(balance.remaining)} sub={balance.pool ? `of ${fmt(balance.pool)} (${fmt(balance.usedTotal)} used)` : "Set your entitlement in Settings"} />
          <Stat icon={<Plane size={15} />} label="Planned leave" value={fmt(stats.plannedLeaveDays)} sub={`${fmt(balance.usedApproved)} approved · ${fmt(balance.usedPending)} pending · ${fmt(balance.usedPlanned)} planned`} />
          <Stat icon={<CalendarCheck size={15} />} label="Total days off" value={stats.totalDaysOff} sub={`${((stats.totalDaysOff / 365) * 100).toFixed(0)}% of the year`} />
          <Stat icon={<Sun size={15} />} label="Longest break" value={stats.longestBreak ? `${stats.longestBreak.length} days` : "—"} sub={stats.longestBreak ? formatRange(stats.longestBreak.start, stats.longestBreak.end) : undefined} />
          <Stat icon={<Sparkles size={15} />} label="Best plan available" value={result.plan.length ? `${result.planDaysOff} days` : "—"} sub={result.plan.length ? `from ${fmt(result.planCost)} leave days in ${result.plan.length} break${result.plan.length > 1 ? "s" : ""}` : "no recommendation yet"} tip="Total days off the optimizer can create with your remaining budget." />
          <Stat icon={<Gauge size={15} />} label="Optimization score" value={score ? `${score.score}%` : "—"} sub={score ? `${score.gain} of ${score.bestGain} possible bonus days` : "Book leave to get a score"} tip="Bonus days (days off minus leave spent) from your booked leave, compared with the best possible use of the same amount of leave." />
        </div>
      )}

      {noData && (
        <div className="mt-5"><EmptyState icon={<Sun size={22} />} title="No holidays loaded" body="Holiday data could not be loaded and none has been added yet. Retry from the banner above or add holidays on the Policies page." /></div>
      )}

      {upcoming.length > 0 && (
        <div className="mt-8 text-center">
          <h2 className="mb-3 text-sm font-semibold text-muted">Next holidays</h2>
          <div className="flex flex-wrap justify-center gap-2">
            {upcoming.map((e) => (
              <button key={e.holiday.id} onClick={() => setPicked(toDay(e.effectiveDate))} className="glass rounded-full px-4 py-2 text-sm hover:scale-105">
                <b>{e.name}</b> <span className="text-muted">· {formatDay(toDay(e.effectiveDate), { weekday: true })}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <Card className="mt-8 p-6">
        <div className="mb-5 flex items-center justify-between">
          <span className="w-24" />
          <h2 className="font-semibold">{engine.year} overview</h2>
          <Link href="/calendar" className="inline-flex w-24 items-center justify-end gap-1 text-sm text-accent">Calendar <ArrowRight size={14} /></Link>
        </div>
        <YearView model={engine.model} calendars={engine.calendars} layers={ALL_LAYERS} suggested={suggested} onPick={setPicked} today={today} year={engine.year} />
        <div className="mt-5 flex flex-wrap justify-center gap-x-4 gap-y-1.5 border-t border-line pt-4">
          {LEGEND.map((l) => <span key={l.key} className="flex items-center gap-1.5 text-xs text-muted"><span className={`h-3 w-3 rounded-full border ${l.cls}`} />{l.label}</span>)}
        </div>
      </Card>

      <div className="mt-8">
        <h2 className="mb-4 text-center font-semibold">Top suggestions</h2>
        {result.plan.length === 0 ? (
          <EmptyState icon={<Sparkles size={20} />} title="No suggestions" body={engine.balance.remaining <= 0 ? "Add your leave entitlement in Settings to get suggestions." : "Nothing meets your preferences. Try relaxing them in the Optimizer."} />
        ) : (
          <>
            <div className="grid gap-4 md:grid-cols-2">
              {[...result.plan].sort((a, b) => b.efficiency - a.efficiency).slice(0, 2).map((r) => <RecCard key={r.key} rec={r} onAdd={() => add(r)} onView={() => setPicked(r.start)} />)}
            </div>
            <div className="mt-4 text-center"><Link href="/optimizer" className="inline-flex items-center gap-1 text-sm text-accent">See all <ArrowRight size={14} /></Link></div>
          </>
        )}
      </div>

      <DayPanel day={picked} onClose={() => setPicked(null)} engine={engine} suggestion={picked !== null ? result.plan.find((p) => p.leaveDates.map(td).includes(picked)) : undefined} />
    </>
  );
}
