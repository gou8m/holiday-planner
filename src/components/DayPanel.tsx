"use client";

import { CalendarPlus, ExternalLink, Trash2 } from "lucide-react";
import { useState } from "react";
import { Badge, Button, Field, Input, Modal, Select, useToast } from "./ui";
import { CATEGORY_LABEL, type LeaveStatus, type LeaveType } from "@/lib/types";
import { type DayNum, WEEKDAY_LONG, formatDay, fromDay, isValidISO, yearOf } from "@/lib/dates";
import { previewCharge } from "@/lib/engine/balance";
import { breakIfOff } from "@/lib/engine/breaks";
import type { Recommendation } from "@/lib/engine/optimizer";
import { useStore } from "@/lib/store";
import type { Engine } from "@/lib/useEngine";

const VERIF: Record<string, { tone: "green" | "amber" | "neutral" | "indigo"; text: string }> = {
  confirmed: { tone: "green", text: "Confirmed" },
  estimated: { tone: "amber", text: "Estimated – may change" },
  awaiting: { tone: "amber", text: "Awaiting official announcement" },
  manual: { tone: "indigo", text: "Added manually" },
};

export function DayPanel({ day, onClose, engine, suggestion }: { day: DayNum | null; onClose: () => void; engine: Engine; suggestion?: Recommendation }) {
  const store = useStore();
  const toast = useToast();
  const [type, setType] = useState<LeaveType>("annual");
  const [status, setStatus] = useState<LeaveStatus>("planned");
  const [evTitle, setEvTitle] = useState("");
  const [obs, setObs] = useState("");
  if (day === null) return null;

  const info = engine.model.info(day);
  const iso = fromDay(day);
  const cals = new Map(engine.calendars.map((c) => [c.id, c]));
  const charge = previewCharge(engine.model, day, day);
  const cost = charge.get(yearOf(day)) ?? 0;
  const ext = breakIfOff(engine.model, day);
  const before = (() => {
    // length of the break that already touches this day's neighbours
    let s = day, e = day + 1;
    while (engine.model.info(s - 1).isOff) s--;
    while (engine.model.info(e).isOff) e++;
    return { left: day - s, right: e - day - 1 };
  })();

  let headline: string;
  if (info.fullHoliday) headline = info.scheduledWorking ? "Public holiday – you do not need to work." : "Holiday falling on your weekend.";
  else if (info.shutdown) headline = `Company shutdown: ${info.shutdown.name}.`;
  else if (!info.scheduledWorking) headline = "Weekend – not a scheduled working day.";
  else if (info.halfHoliday) headline = "Half-day holiday – you work half a day.";
  else if (info.leave) headline = `On leave (${info.leave.status}).`;
  else headline = "Working day.";
  const mustWork = info.scheduledWorking && !info.fullHoliday && !info.shutdown && !info.leave;

  return (
    <Modal open onClose={onClose} title={`${WEEKDAY_LONG[info.weekday]}, ${formatDay(day, { year: true })}`} wide>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm font-medium">{headline}</p>
          {mustWork ? <Badge>You are required to work</Badge> : <Badge tone="green">Day off</Badge>}
          {suggestion && <Badge tone="indigo">Suggested leave day</Badge>}
        </div>

        {suggestion && (
          <p className="rounded-lg bg-accentsoft p-3 text-sm">
            Part of the suggested <b>{suggestion.title}</b>: {suggestion.totalDays} days off for {suggestion.cost} leave day{suggestion.cost === 1 ? "" : "s"}.
          </p>
        )}

        {(info.eligible.length > 0 || info.ineligible.length > 0) && (
          <div className="space-y-3">
            <h3 className="text-sm font-semibold">Holidays on this date</h3>
            {[...info.eligible, ...info.ineligible].map((e) => {
              const h = e.holiday;
              const v = VERIF[h.verification];
              const ov = store.policy.overrides[h.id];
              return (
                <div key={h.id} className="rounded-3xl border border-line p-3 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium">{e.name}{e.halfDay ? " (half day)" : ""}</span>
                    <Badge tone={e.eligible ? "green" : "neutral"}>{e.eligible ? "Applies to you" : "Does not apply"}</Badge>
                  </div>
                  <dl className="mt-2 grid grid-cols-[110px_1fr] gap-y-1 text-xs text-muted">
                    <dt>Calendar</dt><dd className="text-ink">{cals.get(h.calendarId)?.label ?? h.country}</dd>
                    <dt>Category</dt><dd className="text-ink">{CATEGORY_LABEL[h.category]}{h.mandatory ? "" : " · optional"}</dd>
                    <dt>Why</dt><dd className="text-ink">{e.reason}</dd>
                    {h.observedDate && <><dt>Original date</dt><dd className="text-ink">{h.date} (observed {h.observedDate})</dd></>}
                    <dt>Source</dt><dd className="text-ink">{h.source}{h.sourceUrl && <a href={h.sourceUrl} target="_blank" rel="noreferrer" className="ml-1 inline-flex items-center text-accent"><ExternalLink size={11} /></a>}</dd>
                    <dt>Status</dt><dd><Badge tone={v.tone}>{v.text}</Badge></dd>
                    {h.notes && <><dt>Note</dt><dd className="text-ink">{h.notes}</dd></>}
                  </dl>
                  <div className="mt-3 flex flex-wrap items-end gap-2">
                    <Button size="sm" onClick={() => store.setOverride(h.id, { ...ov, eligible: !e.eligible })}>{e.eligible ? "Don’t count this holiday" : "Count this holiday"}</Button>
                    <Input type="date" className="w-40" value={obs} onChange={(ev) => setObs(ev.target.value)} aria-label="Observed date" />
                    <Button size="sm" disabled={!isValidISO(obs)} onClick={() => { store.setOverride(h.id, { ...ov, observedDate: obs }); setObs(""); toast("Observed date saved"); }}>Set observed date</Button>
                    {(ov && Object.keys(ov).length > 0) && <Button size="sm" variant="ghost" onClick={() => store.setOverride(h.id, null)}>Reset</Button>}
                    {h.sourceType === "user" && <Button size="sm" variant="danger" onClick={() => { store.removeCustomHoliday(h.id); onClose(); }}><Trash2 size={13} /></Button>}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div className="space-y-3 border-t border-line pt-4">
          <h3 className="text-sm font-semibold">Leave</h3>
          {info.leave ? (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <Badge tone={info.leave.status === "approved" ? "indigo" : info.leave.status === "pending" ? "amber" : "neutral"}>{info.leave.status}</Badge>
              <span className="text-muted">{info.leave.start === info.leave.end ? info.leave.start : `${info.leave.start} → ${info.leave.end}`} · {info.leave.type}</span>
              <span className="ml-auto flex gap-1.5">
                {(["planned", "pending", "approved"] as LeaveStatus[]).filter((s) => s !== info.leave!.status).map((s) => (
                  <Button key={s} size="sm" onClick={() => { store.updateLeave(info.leave!.id, { status: s }); toast(`Marked ${s}`); }}>Mark {s}</Button>
                ))}
                <Button size="sm" variant="danger" onClick={() => { store.removeLeave(info.leave!.id); toast("Leave removed"); }}>Remove</Button>
              </span>
            </div>
          ) : (
            <>
              <p className="text-sm text-muted">
                {cost === 0 ? "Taking this day as leave would cost no leave days." : `Taking this day as leave costs ${cost} leave day${cost === 1 ? "" : "s"}.`}{" "}
                {before.left + before.right > 0
                  ? <>It would join the days off around it into a <b className="text-ink">{ext.length}-day</b> break (currently {before.left} before + {before.right} after).</>
                  : <>It would be a stand-alone day off.</>}
              </p>
              <div className="flex flex-wrap items-end gap-2">
                <Field label="Type"><Select value={type} onChange={(e) => setType(e.target.value as LeaveType)}><option value="annual">Annual</option><option value="optional">Optional holiday</option><option value="sick">Sick</option><option value="unpaid">Unpaid</option><option value="other">Other</option></Select></Field>
                <Field label="Status"><Select value={status} onChange={(e) => setStatus(e.target.value as LeaveStatus)}><option value="planned">Planned</option><option value="pending">Pending</option><option value="approved">Approved</option></Select></Field>
                <Button variant="primary" onClick={() => { store.addLeave({ start: iso, end: iso, type, status }); toast("Leave added"); }}><CalendarPlus size={15} /> Add leave</Button>
              </div>
            </>
          )}
        </div>

        <div className="space-y-2 border-t border-line pt-4">
          <h3 className="text-sm font-semibold">Personal events</h3>
          {info.events.map((e) => (
            <div key={e.id} className="flex items-center justify-between text-sm"><span>{e.title}</span><Button size="sm" variant="ghost" onClick={() => store.removeEvent(e.id)} aria-label="Delete event"><Trash2 size={14} /></Button></div>
          ))}
          <div className="flex gap-2">
            <Input placeholder="e.g. Flight to Goa" value={evTitle} onChange={(e) => setEvTitle(e.target.value)} />
            <Button disabled={!evTitle.trim()} onClick={() => { store.addEvent({ title: evTitle.trim(), start: iso, end: iso }); setEvTitle(""); toast("Event added"); }}>Add</Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
