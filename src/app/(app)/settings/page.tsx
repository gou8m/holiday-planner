"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, Plus, RotateCcw, Trash2 } from "lucide-react";
import { Badge, Button, Card, Field, Input, NumberInput, PageHeader, Select, Switch, useToast } from "@/components/ui";
import { CLIENT_COUNTRIES, COUNTRIES, REGIONS, TIMEZONES, WORK_COUNTRIES } from "@/lib/countries";
import { DEFAULT_ENTITLEMENT } from "@/lib/defaults";
import { WEEKDAY_SHORT, isValidISO } from "@/lib/dates";
import { useStore } from "@/lib/store";
import { useEngine } from "@/lib/useEngine";
import { computeBalance } from "@/lib/engine/balance";
import { useState } from "react";
import clsx from "clsx";

export default function SettingsPage() {
  const store = useStore();
  const toast = useToast();
  const router = useRouter();
  const engine = useEngine();
  const year = store.year;
  const ent = store.entitlements[year] ?? DEFAULT_ENTITLEMENT;
  const prev = store.entitlements[year - 1];
  const [sd, setSd] = useState({ name: "", start: "", end: "" });
  const setWork = (i: number, patch: object) => store.set({ work: store.work.map((w, k) => (k === i ? { ...w, ...patch } : w)) });
  const setClient = (i: number, patch: object) => store.set({ clients: store.clients.map((w, k) => (k === i ? { ...w, ...patch } : w)) });

  async function enableReminders(v: boolean) {
    if (v && typeof Notification !== "undefined" && Notification.permission !== "granted") {
      const p = await Notification.requestPermission();
      if (p !== "granted") return toast("Notifications are blocked in your browser", "error");
    }
    store.set({ reminders: { ...store.reminders, enabled: v } });
  }
  function carryOver() {
    const remaining = Math.max(0, computeBalance(engine.model, year - 1, prev).remaining);
    store.setEntitlement(year, { carriedForward: remaining });
    toast(`Carried forward ${remaining} day(s) from ${year - 1}`);
  }

  return (
    <>
      <PageHeader title="Settings" subtitle="Everything is saved automatically in this browser." />
      <div className="mb-5 grid grid-cols-2 gap-2 md:hidden">
        <Link href="/policies"><Button className="w-full">Policies</Button></Link><Link href="/simulator"><Button className="w-full">What-if</Button></Link>
      </div>
      <div className="space-y-5">
        <Card className="space-y-4 p-5">
          <h2 className="font-semibold">Profile & locations</h2>
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Name"><Input value={store.name} onChange={(e) => store.set({ name: e.target.value })} /></Field>
            <Field label="Time zone" hint="Used to decide what “today” is. Holiday and leave dates are plain dates and never shift."><Select value={store.timezone} onChange={(e) => store.set({ timezone: e.target.value })}>{[...new Set([store.timezone, ...TIMEZONES])].map((z) => <option key={z}>{z}</option>)}</Select></Field>
          </div>
          {store.work.map((w, i) => (
            <div key={i} className="grid items-end gap-3 md:grid-cols-[1fr_1fr_1fr_auto]">
              <Field label={i === 0 ? "Work country" : `Work location ${i + 1}`}><Select value={w.country} onChange={(e) => setWork(i, { country: e.target.value, region: undefined })}>{WORK_COUNTRIES.map((c) => <option key={c} value={c}>{COUNTRIES[c]}</option>)}<option value="XX">Other</option></Select></Field>
              <Field label="State / region"><Select value={w.region ?? ""} onChange={(e) => setWork(i, { region: e.target.value || undefined })} disabled={!REGIONS[w.country]}><option value="">Not specified</option>{REGIONS[w.country]?.map((r) => <option key={r.code} value={r.code}>{r.name}</option>)}</Select></Field>
              <Field label="City"><Input value={w.city ?? ""} onChange={(e) => setWork(i, { city: e.target.value })} /></Field>
              {store.work.length > 1 && <Button variant="ghost" aria-label="Remove" onClick={() => store.set({ work: store.work.filter((_, k) => k !== i) })}><Trash2 size={15} /></Button>}
            </div>
          ))}
          <Button size="sm" onClick={() => store.set({ work: [...store.work, { country: "IN" }] })}><Plus size={14} /> Add working location</Button>
          {store.clients.map((c, i) => (
            <div key={i} className="grid items-end gap-3 md:grid-cols-[1fr_1fr_1fr_auto]">
              <Field label={c.primary ? "Primary client country" : `Client ${i + 1}`}><Select value={c.country} onChange={(e) => setClient(i, { country: e.target.value, region: undefined })}>{CLIENT_COUNTRIES.map((x) => <option key={x} value={x}>{COUNTRIES[x]}</option>)}<option value="XX">Other</option></Select></Field>
              <Field label="Region"><Select value={c.region ?? ""} onChange={(e) => setClient(i, { region: e.target.value || undefined })} disabled={!REGIONS[c.country]}><option value="">Not specified</option>{REGIONS[c.country]?.map((r) => <option key={r.code} value={r.code}>{r.name}</option>)}</Select></Field>
              <Field label="Label"><Input value={c.label ?? ""} onChange={(e) => setClient(i, { label: e.target.value })} placeholder="optional" /></Field>
              <Button variant="ghost" aria-label="Remove" onClick={() => store.set({ clients: store.clients.filter((_, k) => k !== i) })}><Trash2 size={15} /></Button>
            </div>
          ))}
          <Button size="sm" onClick={() => store.set({ clients: [...store.clients, { country: "GB", region: "GB-ENG", primary: store.clients.length === 0 }] })}><Plus size={14} /> Add client location</Button>
        </Card>

        <Card className="space-y-4 p-5">
          <h2 className="font-semibold">Work schedule</h2>
          <div className="grid max-w-md grid-cols-7 gap-1.5">
            {[1, 2, 3, 4, 5, 6, 0].map((d) => (
              <button key={d} aria-pressed={store.schedule.workingDays[d]} onClick={() => store.set({ schedule: { ...store.schedule, workingDays: store.schedule.workingDays.map((v, i) => (i === d ? !v : v)) } })}
                className={clsx("rounded-full border py-2 text-sm font-medium", store.schedule.workingDays[d] ? "border-accent bg-accentsoft text-accent" : "border-line text-muted")}>{WEEKDAY_SHORT[d]}</button>
            ))}
          </div>
          <p className="text-xs text-muted">Highlighted = working day. Everything else is treated as your weekend, wherever you are.</p>
        </Card>

        <Card className="space-y-4 p-5">
          <div className="flex items-center justify-between"><h2 className="font-semibold">Leave entitlement {year}</h2>{prev && <Button size="sm" onClick={carryOver}>Carry forward from {year - 1}</Button>}</div>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <Field label="Entitled days"><NumberInput value={ent.entitled} onChange={(n) => store.setEntitlement(year, { entitled: n })} /></Field>
            <Field label="Carried forward"><NumberInput value={ent.carriedForward} onChange={(n) => store.setEntitlement(year, { carriedForward: n })} /></Field>
            <Field label="Already used (untracked)" hint="Leave taken before using this app."><NumberInput value={ent.openingUsed} onChange={(n) => store.setEntitlement(year, { openingUsed: n })} /></Field>
            <Field label="Optional days"><NumberInput value={ent.optionalDays} onChange={(n) => store.setEntitlement(year, { optionalDays: n })} /></Field>
          </div>
          <p className="text-sm">Remaining: <b className={engine.balance.overdrawn ? "text-danger" : ""}>{engine.balance.remaining}</b> days</p>
          <div>
            <h3 className="mb-2 text-sm font-medium">Company shutdown periods</h3>
            {store.shutdowns.map((s) => <div key={s.id} className="mb-1 flex items-center justify-between text-sm"><span>{s.name}: {s.start} → {s.end}</span><Button size="sm" variant="ghost" onClick={() => store.removeShutdown(s.id)} aria-label="Remove"><Trash2 size={13} /></Button></div>)}
            <div className="mt-2 flex flex-wrap gap-2"><Input className="max-w-44" placeholder="Name" value={sd.name} onChange={(e) => setSd({ ...sd, name: e.target.value })} /><Input type="date" className="max-w-40" value={sd.start} onChange={(e) => setSd({ ...sd, start: e.target.value, end: sd.end || e.target.value })} aria-label="Start" /><Input type="date" className="max-w-40" value={sd.end} onChange={(e) => setSd({ ...sd, end: e.target.value })} aria-label="End" />
              <Button disabled={!isValidISO(sd.start) || !isValidISO(sd.end) || sd.end < sd.start} onClick={() => { store.addShutdown({ name: sd.name || "Company shutdown", start: sd.start, end: sd.end }); setSd({ name: "", start: "", end: "" }); }}>Add</Button></div>
          </div>
        </Card>

        <Card className="space-y-2 p-5">
          <h2 className="flex items-center gap-2 font-semibold"><Bell size={16} /> Holiday reminders</h2>
          <Switch checked={store.reminders.enabled} onChange={enableReminders} label="Browser notifications" description="Shown when you open HolidayWise, a few days before an upcoming holiday that applies to you." />
          {store.reminders.enabled && <Field label="Days before"><NumberInput value={store.reminders.daysBefore} min={0} max={30} step={1} onChange={(n) => store.set({ reminders: { ...store.reminders, daysBefore: n } })} /></Field>}
        </Card>

        <Card className="space-y-3 p-5">
          <h2 className="font-semibold">Appearance & data</h2>
          <Field label="Theme"><Select value={store.theme} onChange={(e) => store.set({ theme: e.target.value as "light" | "dark" | "system" })}><option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option></Select></Field>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="danger" onClick={() => { if (confirm("Delete all HolidayWise data in this browser?")) { store.reset(); router.replace("/onboarding"); } }}><RotateCcw size={15} /> Reset everything</Button>
            <Badge>Stored locally in your browser</Badge>
          </div>
        </Card>
      </div>
    </>
  );
}
