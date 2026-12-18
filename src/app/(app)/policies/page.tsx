"use client";

import clsx from "clsx";
import { Check, Plus, Trash2, Upload } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { Badge, Button, Card, EmptyState, Field, Input, PageHeader, Select, Switch, useToast } from "@/components/ui";
import { COMPANY_CALENDAR } from "@/lib/holidays/bind";
import { resultKey } from "@/lib/holidays/issues";
import { useHolidayData } from "@/lib/holidays/service";
import { inPolicyScope } from "@/lib/engine/eligibility";
import { parseCSVText, parseExcel, parseICSText, rowsToHolidays, type ParseOutcome } from "@/lib/io/importers";
import { isValidISO } from "@/lib/dates";
import { uid, useStore } from "@/lib/store";
import { useEngine } from "@/lib/useEngine";
import { CATEGORY_LABEL, type CalendarRole, type HolidayCategory, type PolicyType } from "@/lib/types";

const POLICIES: { type: PolicyType; title: string; body: string }[] = [
  { type: "work", title: "Working-location holidays only", body: "Holidays of the country/state you work in." },
  { type: "client", title: "Client-location holidays only", body: "Holidays of your client’s country/region." },
  { type: "both", title: "Both calendars", body: "Union of both; the same date counts once." },
  { type: "company", title: "Company calendar", body: "Only holidays you add/import as your company’s." },
  { type: "custom", title: "Custom", body: "Choose calendars below, then fine-tune each holiday." },
];
const VERIF = { confirmed: "green", estimated: "amber", awaiting: "amber", manual: "indigo" } as const;

export default function PoliciesPage() {
  const store = useStore();
  const { policy } = store;
  const engine = useEngine();
  const toast = useToast();
  const results = useHolidayData((s) => s.results);
  const load = useHolidayData((s) => s.load);
  const [calFilter, setCalFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [onlyEligible, setOnlyEligible] = useState(false);

  const evaluated = engine.model.evaluated
    .filter((e) => e.effectiveDate.startsWith(String(engine.year)) || e.holiday.date.startsWith(String(engine.year)))
    .filter((e) => (calFilter === "all" || e.holiday.calendarId === calFilter) && (!onlyEligible || e.eligible) && e.name.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => a.effectiveDate.localeCompare(b.effectiveDate));
  const calMap = new Map(engine.calendars.map((c) => [c.id, c]));
  const eligibleCount = engine.stats.eligibleHolidayDates;

  return (
    <>
      <PageHeader title="Holiday policies" subtitle="Decide which holidays you actually receive. Nothing is assumed." />

      <Card className="space-y-4 p-5">
        <h2 className="font-semibold">Which holiday calendar does your company follow?</h2>
        <div className="grid gap-2 md:grid-cols-2" role="radiogroup">
          {POLICIES.map((p) => (
            <button key={p.type} role="radio" aria-checked={policy.type === p.type} onClick={() => store.setPolicy({ type: p.type })}
              className={clsx("flex items-start gap-3 rounded-3xl border p-3.5 text-left", policy.type === p.type ? "border-accent bg-accentsoft" : "border-line hover:bg-surface2")}>
              <span className={clsx("mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border", policy.type === p.type ? "border-accent bg-accent text-accentfg" : "border-line")}>{policy.type === p.type && <Check size={12} />}</span>
              <span><span className="block text-sm font-medium">{p.title}</span><span className="block text-xs text-muted">{p.body}</span></span>
            </button>
          ))}
        </div>
        {policy.type === "both" && (
          <Field label="Are all holidays from both calendars applicable?">
            <Select value={policy.bothMode} onChange={(e) => store.setPolicy({ bothMode: e.target.value as "all" | "selected" })}>
              <option value="all">All holidays from both calendars</option>
              <option value="selected">Only holidays I select individually (below)</option>
            </Select>
          </Field>
        )}
        <div className="grid gap-x-8 md:grid-cols-2">
          <Switch checked={policy.includeOptional} onChange={(v) => store.setPolicy({ includeOptional: v })} label="Count optional holidays" description="Otherwise optional holidays are ignored unless individually enabled." />
          <Switch checked={policy.weekendsConsumeLeave} onChange={(v) => store.setPolicy({ weekendsConsumeLeave: v })} label="Weekends inside leave consume leave" />
          <Switch checked={policy.holidaysConsumeLeave} onChange={(v) => store.setPolicy({ holidaysConsumeLeave: v })} label="Holidays inside leave consume leave" />
        </div>
        <p className="rounded-lg bg-surface2 p-3 text-sm">Under this policy you get <b>{eligibleCount}</b> holiday day{eligibleCount === 1 ? "" : "s"} off in {engine.year} ({engine.stats.eligibleOnWorkdays} on working days). Public holidays that are not part of your policy are shown but never counted.</p>
      </Card>

      <h2 className="mb-3 mt-8 font-semibold">Calendars & data sources</h2>
      <div className="grid gap-3 md:grid-cols-2">
        {engine.calendars.filter((c) => c.id !== COMPANY_CALENDAR.id || engine.holidays.some((h) => h.calendarId === c.id) || true).map((c) => {
          const r = results[resultKey(c.country, engine.year)];
          const n = engine.holidays.filter((h) => h.calendarId === c.id && h.date.startsWith(String(engine.year))).length;
          const scope = inPolicyScope(c, policy);
          return (
            <Card key={c.id} className="p-4">
              <div className="flex items-start justify-between gap-2">
                <div><p className="font-medium">{c.label}</p><p className="text-xs text-muted">{n} holiday records in {engine.year}{r ? ` · source: ${r.provider}` : ""}</p></div>
                <div className="flex flex-col items-end gap-1">
                  <Badge tone={c.role === "work" ? "green" : c.role === "client" ? "cyan" : "purple"}>{c.role}</Badge>
                  <Badge tone={scope ? "indigo" : "neutral"}>{scope ? "in policy" : "not in policy"}</Badge>
                </div>
              </div>
              {c.role !== "company" && c.country !== "XX" && (
                <p className={clsx("mt-2 text-xs", !r ? "text-muted" : r.status === "ok" ? "text-holiday" : r.status === "failed" ? "text-danger" : "text-pending")}>
                  {!r ? "Loading…" : r.status === "ok" ? "Data loaded" : r.status === "failed" ? "Failed to load" : r.status === "empty" ? "No holidays published yet" : "Possibly incomplete"}
                  {r && r.warnings.length > 0 && <span className="block text-muted">{r.warnings.at(-1)}</span>}
                </p>
              )}
              {c.role !== "company" && c.country === "XX" && <p className="mt-2 text-xs text-muted">No automatic data. Import or add holidays below.</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                {policy.type === "custom" && (
                  <Button size="sm" variant={policy.enabledCalendarIds.includes(c.id) ? "primary" : "secondary"} onClick={() => store.setPolicy({ enabledCalendarIds: policy.enabledCalendarIds.includes(c.id) ? policy.enabledCalendarIds.filter((x) => x !== c.id) : [...policy.enabledCalendarIds, c.id] })}>
                    {policy.enabledCalendarIds.includes(c.id) ? "Enabled" : "Enable"}
                  </Button>
                )}
                {c.role !== "company" && c.country !== "XX" && <Button size="sm" onClick={() => void load(c.country, engine.year, true)}>Refresh data</Button>}
                {store.extraCalendars.some((x) => x.id === c.id) && <Button size="sm" variant="danger" onClick={() => { store.removeExtraCalendar(c.id); toast("Calendar removed"); }}><Trash2 size={13} /> Remove</Button>}
              </div>
            </Card>
          );
        })}
      </div>

      <AddHolidays calendars={engine.calendars} />

      <h2 className="mb-3 mt-8 font-semibold">Holidays in {engine.year}</h2>
      <Card className="p-4">
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <Input className="max-w-56" placeholder="Search by name" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search holidays" />
          <Select className="max-w-60" value={calFilter} onChange={(e) => setCalFilter(e.target.value)} aria-label="Calendar filter">
            <option value="all">All calendars</option>{engine.calendars.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </Select>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={onlyEligible} onChange={(e) => setOnlyEligible(e.target.checked)} /> Only those that apply</label>
        </div>
        {evaluated.length === 0 ? <EmptyState icon={<Upload size={20} />} title="No holidays to show" body="Nothing matches, or data hasn’t loaded. Add or import holidays above." /> : (
          <ul className="divide-y divide-line">
            {evaluated.map((e) => {
              const ov = policy.overrides[e.holiday.id];
              return (
                <li key={e.holiday.id} className="flex flex-wrap items-center gap-3 py-2.5">
                  <span className="w-20 shrink-0 text-sm tabular-nums text-muted">{e.effectiveDate.slice(5)}{e.holiday.observedDate || ov?.observedDate ? "*" : ""}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{e.name}{e.halfDay ? " (½ day)" : ""}</p>
                    <p className="truncate text-xs text-muted">{calMap.get(e.holiday.calendarId)?.label} · {CATEGORY_LABEL[e.holiday.category]} · {e.holiday.source}</p>
                  </div>
                  <Badge tone={VERIF[e.holiday.verification]}>{e.holiday.verification}</Badge>
                  <Button size="sm" variant={e.eligible ? "primary" : "secondary"} aria-pressed={e.eligible} title={e.reason}
                    onClick={() => store.setOverride(e.holiday.id, { ...ov, eligible: !e.eligible })}>{e.eligible ? "Applies" : "Doesn’t apply"}</Button>
                  {ov && <Button size="sm" variant="ghost" onClick={() => store.setOverride(e.holiday.id, null)}>Reset</Button>}
                </li>
              );
            })}
          </ul>
        )}
        <p className="mt-3 text-xs text-muted">* uses an observed/substitute date that differs from the original. Click a date on the calendar to correct an observed date.</p>
      </Card>
    </>
  );
}

function AddHolidays({ calendars }: { calendars: ReturnType<typeof useEngine>["calendars"] }) {
  const store = useStore();
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [target, setTarget] = useState(COMPANY_CALENDAR.id);
  const [category, setCategory] = useState<HolidayCategory>("company");
  const [name, setName] = useState(""); const [date, setDate] = useState(""); const [observed, setObserved] = useState(""); const [half, setHalf] = useState(false);
  const [parsed, setParsed] = useState<ParseOutcome | null>(null);
  const [newCal, setNewCal] = useState({ name: "", role: "work" as CalendarRole });

  const cal = calendars.find((c) => c.id === target) ?? COMPANY_CALENDAR;
  const targets = useMemo(() => calendars.filter((c) => c.role === "company" || store.extraCalendars.some((x) => x.id === c.id) || true), [calendars, store.extraCalendars]);

  function addOne() {
    if (!name.trim() || !isValidISO(date) || (observed && !isValidISO(observed))) return toast("Enter a name and valid dates", "error");
    const hs = rowsToHolidays([{ name: name.trim(), date, observedDate: observed || undefined, halfDay: half }], cal, category);
    store.addCustomHolidays(hs);
    if (!store.extraCalendars.some((c) => c.id === cal.id) && cal.id === COMPANY_CALENDAR.id) store.addExtraCalendar(COMPANY_CALENDAR);
    setName(""); setDate(""); setObserved(""); setHalf(false);
    toast("Holiday added");
  }
  async function onFile(f: File) {
    try {
      const lower = f.name.toLowerCase();
      setParsed(lower.endsWith(".ics") ? parseICSText(await f.text()) : lower.endsWith(".xlsx") ? await parseExcel(f) : parseCSVText(await f.text()));
    } catch (e) {
      setParsed({ rows: [], errors: [`Could not read this file: ${e instanceof Error ? e.message : "unknown error"}`] });
    }
  }
  function confirmImport() {
    if (!parsed?.rows.length) return;
    if (cal.id === COMPANY_CALENDAR.id && !store.extraCalendars.some((c) => c.id === cal.id)) store.addExtraCalendar(COMPANY_CALENDAR);
    store.addCustomHolidays(rowsToHolidays(parsed.rows, cal, category));
    toast(`Imported ${parsed.rows.length} holidays into ${cal.label}`);
    setParsed(null);
    if (fileRef.current) fileRef.current.value = "";
  }
  function createCalendar() {
    if (!newCal.name.trim()) return;
    const id = `${newCal.role}:custom:${uid().slice(0, 8)}`;
    const c = { id, role: newCal.role, country: "XX", label: newCal.name.trim() };
    store.addExtraCalendar(c);
    setTarget(id);
    setNewCal({ ...newCal, name: "" });
    toast("Calendar created");
  }

  return (
    <>
      <h2 className="mb-3 mt-8 font-semibold">Add or import holidays</h2>
      <Card className="space-y-5 p-5">
        <p className="text-sm text-muted">Use this for state holidays (e.g. Telangana), your company’s own calendar, or holidays announced after the year began. Imported holidays are marked as manually added.</p>
        <div className="grid gap-3 md:grid-cols-3">
          <Field label="Add to calendar"><Select value={target} onChange={(e) => { setTarget(e.target.value); const c = calendars.find((x) => x.id === e.target.value); setCategory(c?.role === "company" ? "company" : "state"); }}>{targets.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</Select></Field>
          <Field label="Category"><Select value={category} onChange={(e) => setCategory(e.target.value as HolidayCategory)}>{(Object.keys(CATEGORY_LABEL) as HolidayCategory[]).map((k) => <option key={k} value={k}>{CATEGORY_LABEL[k]}</option>)}</Select></Field>
          <Field label="Or create a new calendar">
            <div className="flex gap-2"><Input placeholder="e.g. Telangana state holidays" value={newCal.name} onChange={(e) => setNewCal({ ...newCal, name: e.target.value })} />
              <Select className="w-28" value={newCal.role} onChange={(e) => setNewCal({ ...newCal, role: e.target.value as CalendarRole })}><option value="work">Work</option><option value="client">Client</option><option value="company">Company</option></Select>
              <Button onClick={createCalendar} aria-label="Create calendar"><Plus size={15} /></Button></div>
          </Field>
        </div>
        <div className="grid gap-3 md:grid-cols-[1fr_150px_150px_auto_auto] md:items-end">
          <Field label="Holiday name"><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <Field label="Date"><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
          <Field label="Observed (optional)"><Input type="date" value={observed} onChange={(e) => setObserved(e.target.value)} /></Field>
          <label className="flex items-center gap-2 pb-2 text-sm"><input type="checkbox" checked={half} onChange={(e) => setHalf(e.target.checked)} /> Half day</label>
          <Button variant="primary" onClick={addOne}><Plus size={15} /> Add</Button>
        </div>
        <div className="border-t border-line pt-4">
          <Field label="Import from file" hint="CSV / Excel (.xlsx) columns: name, date, [observed], [category], [half day]. Or an .ics calendar.">
            <input ref={fileRef} type="file" accept=".csv,.xlsx,.ics,.txt" onChange={(e) => e.target.files?.[0] && void onFile(e.target.files[0])} className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-accentsoft file:px-3 file:py-2 file:text-sm file:font-medium file:text-accent" />
          </Field>
          {parsed && (
            <div className="mt-3 space-y-2 rounded-3xl bg-surface2 p-3 text-sm">
              <p><b>{parsed.rows.length}</b> valid row(s) found into <b>{cal.label}</b>.</p>
              {parsed.errors.slice(0, 5).map((e) => <p key={e} className="text-danger">{e}</p>)}
              {parsed.errors.length > 5 && <p className="text-muted">…and {parsed.errors.length - 5} more problems.</p>}
              <ul className="max-h-32 overflow-y-auto text-xs text-muted">{parsed.rows.slice(0, 8).map((r, i) => <li key={i}>{r.date} — {r.name}</li>)}</ul>
              <div className="flex gap-2"><Button variant="primary" size="sm" disabled={!parsed.rows.length} onClick={confirmImport}>Import {parsed.rows.length}</Button><Button size="sm" onClick={() => setParsed(null)}>Cancel</Button></div>
            </div>
          )}
        </div>
        {store.customHolidays.length > 0 && <p className="text-xs text-muted">{store.customHolidays.length} manually added holiday(s) stored.</p>}
      </Card>
    </>
  );
}
