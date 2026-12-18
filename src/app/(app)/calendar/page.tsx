"use client";

import { ChevronLeft, ChevronRight, Download, Printer, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { ALL_LAYERS, LEGEND, ListView, MonthView, YearView, type Layers } from "@/components/CalendarViews";
import { DayPanel } from "@/components/DayPanel";
import { Badge, Button, Card, Input, PageHeader, Segmented, Switch, useToast } from "@/components/ui";
import { MONTH_LONG, toDay, todayISO } from "@/lib/dates";
import { buildICS, holidaysToICS, leaveToICS } from "@/lib/io/ics";
import { download } from "@/lib/io/export";
import { useStore } from "@/lib/store";
import { useEngine, useOptimizer } from "@/lib/useEngine";

type View = "year" | "month" | "list";

export default function CalendarPage() {
  const store = useStore();
  const engine = useEngine();
  const { result } = useOptimizer(engine);
  const toast = useToast();
  const [view, setView] = useState<View>("year");
  const [month, setMonth] = useState(new Date().getMonth());
  const [layers, setLayers] = useState<Layers>(ALL_LAYERS);
  const [picked, setPicked] = useState<number | null>(null);
  const [q, setQ] = useState("");
  const [showIneligible, setShowIneligible] = useState(false);
  const today = toDay(todayISO(store.timezone));
  const suggested = useMemo(() => new Set(result.plan.flatMap((p) => p.leaveDates.map(toDay))), [result]);

  const hits = q.trim()
    ? engine.model.evaluated.filter((e) => e.name.toLowerCase().includes(q.toLowerCase()) && e.effectiveDate.startsWith(String(engine.year)))
    : [];
  const set = (k: keyof Layers) => (v: boolean) => setLayers({ ...layers, [k]: v });

  function exportICS() {
    const hol = engine.model.evaluated.filter((e) => e.eligible).map((e) => ({ holiday: e.holiday, date: e.effectiveDate, name: e.name }));
    download(`holidaywise-${engine.year}.ics`, buildICS([...holidaysToICS(hol), ...leaveToICS(store.leave)], "HolidayWise"), "text/calendar");
    toast("Calendar exported");
  }

  return (
    <>
      <PageHeader title="Holiday calendar" subtitle="Click any date to see why it is (or isn’t) a day off."
        actions={<><Button onClick={exportICS}><Download size={15} /> Export ICS</Button><Button onClick={() => window.print()}><Printer size={15} /> Print</Button></>} />

      <div className="grid gap-5 lg:grid-cols-[1fr_260px]">
        <Card className="p-5">
          <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-3">
            <Segmented<View> value={view} onChange={setView} options={[{ value: "year", label: "Year" }, { value: "month", label: "Month" }, { value: "list", label: "List" }]} />
            {view === "month" && (
              <div className="flex items-center gap-1">
                <Button variant="ghost" size="sm" aria-label="Previous month" onClick={() => setMonth((m) => (m + 11) % 12)}><ChevronLeft size={16} /></Button>
                <span className="w-24 text-center text-sm font-medium">{MONTH_LONG[month]}</span>
                <Button variant="ghost" size="sm" aria-label="Next month" onClick={() => setMonth((m) => (m + 1) % 12)}><ChevronRight size={16} /></Button>
              </div>
            )}
          </div>
          <h2 className="print-only mb-3 text-xl font-semibold">HolidayWise – {engine.year}</h2>
          {view === "year" && <YearView {...{ model: engine.model, calendars: engine.calendars, layers, suggested, today, onPick: setPicked, year: engine.year }} />}
          {view === "month" && <MonthView {...{ model: engine.model, calendars: engine.calendars, layers, suggested, today, onPick: setPicked, year: engine.year, month }} />}
          {view === "list" && <ListView model={engine.model} year={engine.year} calendars={engine.calendars} onPick={setPicked} showIneligible={showIneligible} />}
          <div className="mt-5 flex flex-wrap gap-x-4 gap-y-1.5 border-t border-line pt-3">
            {LEGEND.map((l) => <span key={l.key} className="flex items-center gap-1.5 text-xs text-muted"><span className={`h-3 w-3 rounded border ${l.cls}`} />{l.label}</span>)}
          </div>
        </Card>

        <div className="no-print space-y-4">
          <Card className="p-4">
            <div className="relative"><Search size={15} className="absolute left-3 top-2.5 text-muted" /><Input className="pl-9" placeholder="Search holidays…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search holidays" /></div>
            {q.trim() && (
              <ul className="mt-3 max-h-56 space-y-1 overflow-y-auto text-sm">
                {hits.length === 0 && <li className="text-muted">No matches.</li>}
                {hits.map((e) => (
                  <li key={e.holiday.id}><button className="flex w-full justify-between gap-2 rounded-md px-2 py-1 text-left hover:bg-surface2" onClick={() => { setPicked(toDay(e.effectiveDate)); }}>
                    <span className="truncate">{e.name}</span><span className="shrink-0 text-muted">{e.effectiveDate.slice(5)}</span></button></li>
                ))}
              </ul>
            )}
          </Card>
          <Card className="p-4">
            <h3 className="mb-1 text-sm font-semibold">Layers</h3>
            <Switch checked={layers.work} onChange={set("work")} label="Work-location holidays" />
            <Switch checked={layers.client} onChange={set("client")} label="Client holidays" />
            <Switch checked={layers.company} onChange={set("company")} label="Company holidays" />
            <Switch checked={layers.weekends} onChange={set("weekends")} label="Weekends" />
            <Switch checked={layers.leave} onChange={set("leave")} label="Planned leave" />
            <Switch checked={layers.suggested} onChange={set("suggested")} label="Recommended leave" />
            {view === "list" && <Switch checked={showIneligible} onChange={setShowIneligible} label="Show non-applicable" description="Holidays outside your policy" />}
          </Card>
          <Card className="p-4 text-sm">
            <h3 className="mb-2 font-semibold">Calendars in use</h3>
            <ul className="space-y-1.5">
              {engine.calendars.filter((c) => c.country !== "XX" || engine.holidays.some((h) => h.calendarId === c.id)).map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-2"><span className="truncate text-muted">{c.label}</span>
                  <Badge tone={c.role === "work" ? "green" : c.role === "client" ? "cyan" : "purple"}>{c.role}</Badge></li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
      <DayPanel day={picked} onClose={() => setPicked(null)} engine={engine} suggestion={picked !== null ? result.plan.find((p) => p.leaveDates.map(toDay).includes(picked)) : undefined} />
    </>
  );
}
