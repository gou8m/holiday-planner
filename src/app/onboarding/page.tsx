"use client";

import clsx from "clsx";
import { ArrowLeft, ArrowRight, Check, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Badge, Button, Card, Field, Input, NumberInput, Select, Switch } from "@/components/ui";
import { CLIENT_COUNTRIES, COUNTRIES, REGIONS, WORK_COUNTRIES, TIMEZONES } from "@/lib/countries";
import { DEFAULT_ENTITLEMENT, DEFAULT_PREFS, DEFAULT_POLICY } from "@/lib/defaults";
import { MONTH_SHORT, WEEKDAY_SHORT, isValidISO } from "@/lib/dates";
import { uid, useStore } from "@/lib/store";
import type { ClientRef, HolidayPolicy, LeaveEntry, LocationRef, PolicyType } from "@/lib/types";

const STEPS = ["Work location", "Client", "Holiday policy", "Schedule", "Leave", "Preferences"];

const POLICIES: { type: PolicyType; title: string; body: string }[] = [
  { type: "work", title: "Only my working-location holidays", body: "e.g. Indian national + Telangana holidays." },
  { type: "client", title: "Only my client-location holidays", body: "e.g. UK public holidays." },
  { type: "both", title: "Both working and client locations", body: "Combine both calendars (duplicate dates count once)." },
  { type: "company", title: "Company-specific calendar", body: "Only holidays you add or import from your employer's calendar." },
  { type: "custom", title: "Custom policy", body: "Pick exactly which calendars and individual holidays apply." },
];

export default function Onboarding() {
  const router = useRouter();
  const store = useStore();
  const [step, setStep] = useState(0);
  const thisYear = store.year;

  const [name, setName] = useState(store.name);
  const [tz, setTz] = useState(store.timezone);
  const [work, setWork] = useState<LocationRef>(store.work[0] ?? { country: "IN", region: "IN-TG", city: "" });
  const [client, setClient] = useState<ClientRef>(store.clients[0] ?? { country: "GB", region: "GB-ENG", primary: true });
  const [noClient, setNoClient] = useState(false);
  const [policy, setPolicy] = useState<HolidayPolicy>({ ...DEFAULT_POLICY, ...store.policy });
  const [days, setDays] = useState<boolean[]>(store.schedule.workingDays);
  const [hours, setHours] = useState(store.schedule.hoursPerDay ?? 8);
  const [skipLeave, setSkipLeave] = useState(false);
  const [ent, setEnt] = useState({ entitled: 20, remaining: 20, carry: 0, optional: 0 });
  const [shut, setShut] = useState<{ name: string; start: string; end: string }[]>([]);
  const [prefs, setPrefs] = useState(store.prefs ?? DEFAULT_PREFS);
  const [existing, setExisting] = useState<{ start: string; end: string }[]>([]);

  const pool = ent.entitled + ent.carry;
  const next = () => setStep((s) => Math.min(STEPS.length - 1, s + 1));

  function finish() {
    const entitlements = { ...store.entitlements };
    if (!skipLeave)
      entitlements[thisYear] = { ...DEFAULT_ENTITLEMENT, entitled: ent.entitled, carriedForward: ent.carry, optionalDays: ent.optional, openingUsed: Math.max(0, pool - ent.remaining) };
    const leave: LeaveEntry[] = existing
      .filter((e) => isValidISO(e.start) && isValidISO(e.end) && e.end >= e.start)
      .map((e) => ({ id: uid(), start: e.start, end: e.end, type: "annual", status: "planned" }));
    store.set({
      onboarded: true,
      name,
      timezone: tz,
      work: [work],
      clients: noClient ? [] : [client],
      policy: { ...policy, includeOptional: prefs.includeOptional },
      schedule: { workingDays: days, hoursPerDay: hours },
      shutdowns: shut.filter((s) => isValidISO(s.start) && isValidISO(s.end) && s.end >= s.start).map((s) => ({ id: uid(), name: s.name || "Company shutdown", start: s.start, end: s.end })),
      entitlements,
      prefs,
      leave: [...store.leave, ...leave],
    });
    router.replace("/");
  }

  const canNext = step === 0 ? !!work.country : true;

  return (
    <div className="mx-auto flex min-h-screen max-w-2xl flex-col px-4 py-8">
      <div className="mb-6 text-center">
        <h1 className="text-2xl font-semibold tracking-tight">Welcome to HolidayWise</h1>
        <p className="mt-1 text-sm text-muted">A few questions so we only count the holidays you actually get.</p>
      </div>
      <ol className="mb-6 flex items-center gap-1.5" aria-label="Progress">
        {STEPS.map((s, i) => (
          <li key={s} className="flex-1">
            <div className={clsx("h-1.5 rounded-full", i <= step ? "bg-accent" : "bg-line")} />
            <span className={clsx("mt-1 hidden text-[11px] sm:block", i === step ? "font-medium text-ink" : "text-muted")}>{s}</span>
          </li>
        ))}
      </ol>

      <Card className="pop flex-1 space-y-5 p-7" key={step}>
        {step === 0 && (
          <>
            <h2 className="text-lg font-semibold">Where do you physically work?</h2>
            <Field label="Your name (optional)"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Alex" /></Field>
            <Field label="Country">
              <Select value={work.country} onChange={(e) => setWork({ country: e.target.value, region: REGIONS[e.target.value]?.[0]?.code, city: work.city })}>
                {WORK_COUNTRIES.map((c) => <option key={c} value={c}>{COUNTRIES[c]}</option>)}
                <option value="XX">Other</option>
              </Select>
            </Field>
            {REGIONS[work.country] && (
              <Field label={work.country === "IN" ? "State" : "State / region"} hint={work.country === "IN" ? "Automatic data covers Indian national holidays; state holidays can be added on the Policies page." : undefined}>
                <Select value={work.region ?? ""} onChange={(e) => setWork({ ...work, region: e.target.value || undefined })}>
                  <option value="">Not specified</option>
                  {REGIONS[work.country].map((r) => <option key={r.code} value={r.code}>{r.name}</option>)}
                </Select>
              </Field>
            )}
            {work.country === "XX" && <p className="rounded-lg bg-pendingsoft p-3 text-sm">No automatic data for this country. You can add holidays by importing a CSV/ICS or manually on the Policies page.</p>}
            <Field label="City (optional)"><Input value={work.city ?? ""} onChange={(e) => setWork({ ...work, city: e.target.value })} placeholder="e.g. Hyderabad" /></Field>
            <Field label="Time zone"><Select value={tz} onChange={(e) => setTz(e.target.value)}>{[...new Set([tz, ...TIMEZONES])].map((z) => <option key={z}>{z}</option>)}</Select></Field>
          </>
        )}

        {step === 1 && (
          <>
            <h2 className="text-lg font-semibold">Which country is your client in?</h2>
            <Switch checked={noClient} onChange={setNoClient} label="I don't work with an overseas client" />
            {!noClient && (
              <>
                <Field label="Client country">
                  <Select value={client.country} onChange={(e) => setClient({ ...client, country: e.target.value, region: undefined })}>
                    {CLIENT_COUNTRIES.map((c) => <option key={c} value={c}>{COUNTRIES[c]}</option>)}
                    <option value="XX">Other</option>
                  </Select>
                </Field>
                {REGIONS[client.country] && (
                  <Field label="Region (optional)" hint="Regional bank holidays differ – e.g. Scotland vs England.">
                    <Select value={client.region ?? ""} onChange={(e) => setClient({ ...client, region: e.target.value || undefined })}>
                      <option value="">Not specified</option>
                      {REGIONS[client.country].map((r) => <option key={r.code} value={r.code}>{r.name}</option>)}
                    </Select>
                  </Field>
                )}
                <p className="text-xs text-muted">One primary client for now – more locations can be added later in Settings.</p>
              </>
            )}
          </>
        )}

        {step === 2 && (
          <>
            <div>
              <h2 className="text-lg font-semibold">Which holiday calendar does your company follow?</h2>
              <p className="mt-1 text-sm text-muted">We never assume client or location holidays are granted – this is your call.</p>
            </div>
            <div className="space-y-2" role="radiogroup">
              {POLICIES.filter((p) => !(noClient && (p.type === "client" || p.type === "both"))).map((p) => (
                <button key={p.type} role="radio" aria-checked={policy.type === p.type} onClick={() => setPolicy({ ...policy, type: p.type })}
                  className={clsx("flex w-full items-start gap-3 rounded-3xl border p-3.5 text-left", policy.type === p.type ? "border-accent bg-accentsoft" : "border-line hover:bg-surface2")}>
                  <span className={clsx("mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border", policy.type === p.type ? "border-accent bg-accent text-accentfg" : "border-line")}>{policy.type === p.type && <Check size={12} />}</span>
                  <span><span className="block text-sm font-medium">{p.title}</span><span className="block text-xs text-muted">{p.body}</span></span>
                </button>
              ))}
            </div>
            {policy.type === "both" && (
              <Field label="Are all holidays from both calendars applicable?">
                <Select value={policy.bothMode} onChange={(e) => setPolicy({ ...policy, bothMode: e.target.value as "all" | "selected" })}>
                  <option value="all">Yes – all holidays from both calendars</option>
                  <option value="selected">No – only holidays I select individually</option>
                </Select>
              </Field>
            )}
            {(policy.type === "custom" || policy.type === "company" || (policy.type === "both" && policy.bothMode === "selected")) && (
              <p className="rounded-lg bg-accentsoft p-3 text-sm">You’ll choose the exact calendars/holidays on the <b>Policies</b> page right after setup. Until then nothing from this policy is counted.</p>
            )}
          </>
        )}

        {step === 3 && (
          <>
            <h2 className="text-lg font-semibold">Your work schedule</h2>
            <div>
              <p className="mb-2 text-sm font-medium">Working days</p>
              <div className="grid grid-cols-7 gap-1.5">
                {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                  <button key={d} aria-pressed={days[d]} onClick={() => setDays(days.map((v, i) => (i === d ? !v : v)))}
                    className={clsx("rounded-full border py-2.5 text-sm font-medium", days[d] ? "border-accent bg-accentsoft text-accent" : "border-line text-muted")}>
                    {WEEKDAY_SHORT[d]}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-xs text-muted">Days that are not highlighted are your weekend – they never cost leave (unless you change that in the next step).</p>
            </div>
            <Field label="Standard hours per day (optional)"><NumberInput value={hours} min={1} max={24} step={0.5} onChange={setHours} /></Field>
            {days.every((d) => !d) && <p className="text-sm text-danger">Pick at least one working day.</p>}
          </>
        )}

        {step === 4 && (
          <>
            <h2 className="text-lg font-semibold">Annual leave for {thisYear}</h2>
            <Switch checked={skipLeave} onChange={setSkipLeave} label="Skip – I’ll enter this later" />
            {!skipLeave && (
              <>
                <div className="grid grid-cols-2 gap-4">
                  <Field label="Annual entitlement (days)"><NumberInput value={ent.entitled} onChange={(n) => setEnt({ ...ent, entitled: n, remaining: Math.min(ent.remaining, n + ent.carry) })} /></Field>
                  <Field label="Remaining balance (days)" hint="What you have left today."><NumberInput value={ent.remaining} max={pool} onChange={(n) => setEnt({ ...ent, remaining: n })} /></Field>
                  <Field label="Carry-forward (days)"><NumberInput value={ent.carry} onChange={(n) => setEnt({ ...ent, carry: n })} /></Field>
                  <Field label="Optional / floating holidays"><NumberInput value={ent.optional} onChange={(n) => setEnt({ ...ent, optional: n })} /></Field>
                </div>
                <div>
                  <p className="mb-2 text-sm font-medium">Company shutdown periods</p>
                  {shut.map((s, i) => (
                    <div key={i} className="mb-2 flex flex-wrap items-center gap-2">
                      <Input className="min-w-32 flex-1" placeholder="Name" value={s.name} onChange={(e) => setShut(shut.map((x, k) => (k === i ? { ...x, name: e.target.value } : x)))} />
                      <Input type="date" className="w-40" value={s.start} onChange={(e) => setShut(shut.map((x, k) => (k === i ? { ...x, start: e.target.value } : x)))} aria-label="Shutdown start" />
                      <Input type="date" className="w-40" value={s.end} onChange={(e) => setShut(shut.map((x, k) => (k === i ? { ...x, end: e.target.value } : x)))} aria-label="Shutdown end" />
                      <Button variant="ghost" size="sm" aria-label="Remove" onClick={() => setShut(shut.filter((_, k) => k !== i))}><Trash2 size={14} /></Button>
                    </div>
                  ))}
                  <Button size="sm" onClick={() => setShut([...shut, { name: "", start: "", end: "" }])}><Plus size={14} /> Add shutdown</Button>
                </div>
                <Switch checked={policy.weekendsConsumeLeave} onChange={(v) => setPolicy({ ...policy, weekendsConsumeLeave: v })} label="Weekends consume leave" description="Normally off. Turn on only if your employer counts calendar days." />
                <Switch checked={policy.holidaysConsumeLeave} onChange={(v) => setPolicy({ ...policy, holidaysConsumeLeave: v })} label="Public holidays inside a leave period consume leave" description="Normally off." />
              </>
            )}
          </>
        )}

        {step === 5 && (
          <>
            <h2 className="text-lg font-semibold">Planning preferences</h2>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Max leave days to spend" hint="Blank = whole balance."><Input type="number" min={0} step={0.5} value={prefs.maxLeaveDays ?? ""} onChange={(e) => setPrefs({ ...prefs, maxLeaveDays: e.target.value === "" ? null : Math.max(0, parseFloat(e.target.value) || 0) })} /></Field>
              <Field label="Minimum break length (days)"><NumberInput value={prefs.minBreakLength} min={1} max={30} step={1} onChange={(n) => setPrefs({ ...prefs, minBreakLength: n })} /></Field>
            </div>
            <Field label="Prefer"><Select value={prefs.preferLongBreaks ? "long" : "short"} onChange={(e) => setPrefs({ ...prefs, preferLongBreaks: e.target.value === "long" })}>
              <option value="long">Fewer, longer breaks</option><option value="short">More, shorter breaks</option></Select></Field>
            <Switch checked={prefs.includeOptional} onChange={(v) => setPrefs({ ...prefs, includeOptional: v })} label="Include optional holidays" />
            <Switch checked={prefs.allowMonFri} onChange={(v) => setPrefs({ ...prefs, allowMonFri: v })} label="Allow leave on Mondays and Fridays" />
            <div>
              <p className="mb-2 text-sm font-medium">Months to avoid</p>
              <div className="flex flex-wrap gap-1.5">
                {MONTH_SHORT.map((m, i) => {
                  const on = prefs.excludedMonths.includes(i);
                  return <button key={m} aria-pressed={on} onClick={() => setPrefs({ ...prefs, excludedMonths: on ? prefs.excludedMonths.filter((x) => x !== i) : [...prefs.excludedMonths, i] })}
                    className={clsx("rounded-full border px-2.5 py-1 text-xs font-medium", on ? "border-danger bg-dangersoft text-danger" : "border-line text-muted")}>{m}</button>;
                })}
              </div>
            </div>
            <div>
              <p className="mb-2 text-sm font-medium">Leave you’ve already planned</p>
              {existing.map((e, i) => (
                <div key={i} className="mb-2 flex items-center gap-2">
                  <Input type="date" value={e.start} onChange={(ev) => setExisting(existing.map((x, k) => (k === i ? { ...x, start: ev.target.value, end: x.end || ev.target.value } : x)))} aria-label="Leave start" />
                  <Input type="date" value={e.end} onChange={(ev) => setExisting(existing.map((x, k) => (k === i ? { ...x, end: ev.target.value } : x)))} aria-label="Leave end" />
                  <Button variant="ghost" size="sm" aria-label="Remove" onClick={() => setExisting(existing.filter((_, k) => k !== i))}><Trash2 size={14} /></Button>
                </div>
              ))}
              <Button size="sm" onClick={() => setExisting([...existing, { start: "", end: "" }])}><Plus size={14} /> Add planned leave</Button>
            </div>
            <Badge tone="indigo">You can change everything later in Settings.</Badge>
          </>
        )}
      </Card>

      <div className="mt-5 flex items-center justify-between">
        <Button variant="ghost" disabled={step === 0} onClick={() => setStep(step - 1)}><ArrowLeft size={16} /> Back</Button>
        {step < STEPS.length - 1 ? (
          <Button variant="primary" disabled={!canNext || (step === 3 && days.every((d) => !d))} onClick={next}>Continue <ArrowRight size={16} /></Button>
        ) : (
          <Button variant="primary" onClick={finish}>Finish setup <Check size={16} /></Button>
        )}
      </div>
    </div>
  );
}
