"use client";

import clsx from "clsx";
import { CalendarPlus, ClipboardCopy, Download, FileText, Pencil, Trash2, Undo2 } from "lucide-react";
import { useMemo, useState } from "react";
import { Badge, Button, Card, EmptyState, Field, fmt, Input, Modal, PageHeader, Select, Textarea, useToast } from "@/components/ui";
import { MONTH_SHORT, formatISO, isValidISO, toDay, yearOf } from "@/lib/dates";
import { previewCharge } from "@/lib/engine/balance";
import { buildICS, leaveToICS } from "@/lib/io/ics";
import { copyText, download } from "@/lib/io/export";
import { buildPlanPDF } from "@/lib/io/pdf";
import { useStore } from "@/lib/store";
import { useEngine, useOptimizer } from "@/lib/useEngine";
import { useAddRecommendation } from "@/components/RecCard";
import type { LeaveEntry, LeaveStatus, LeaveType } from "@/lib/types";

const TONE = { approved: "indigo", pending: "amber", planned: "neutral" } as const;

export default function PlanPage() {
  const store = useStore();
  const engine = useEngine();
  const { result } = useOptimizer(engine);
  const addRec = useAddRecommendation(engine);
  const toast = useToast();
  const [editing, setEditing] = useState<Partial<LeaveEntry> | null>(null);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const b = engine.balance;

  const yearLeave = store.leave.filter((l) => yearOf(toDay(l.start)) === engine.year || yearOf(toDay(l.end)) === engine.year).sort((a, c) => a.start.localeCompare(c.start));
  const groups: { status: LeaveStatus; label: string }[] = [{ status: "approved", label: "Approved" }, { status: "pending", label: "Pending" }, { status: "planned", label: "Planned (not yet applied)" }];
  const chargeOf = (l: LeaveEntry) => {
    let t = 0;
    for (let d = toDay(l.start); d <= toDay(l.end); d++) if (yearOf(d) === engine.year && engine.model.info(d).leave?.id === l.id) t += engine.model.info(d).chargeIfLeave;
    return t;
  };
  const byMonth = useMemo(() => {
    const m = Array(12).fill(0);
    for (const d of engine.model.leaveDayNums()) if (yearOf(d) === engine.year) { const i = engine.model.info(d); if (i.leave?.type === "annual") m[new Date(d * 86400000).getUTCMonth()] += i.chargeIfLeave; }
    return m as number[];
  }, [engine.model, engine.year]);
  const maxM = Math.max(1, ...byMonth);
  const sel = yearLeave.filter((l) => checked.has(l.id));
  const exportSet = sel.length ? sel : yearLeave;

  const preview = editing?.start && editing?.end && isValidISO(editing.start) && isValidISO(editing.end) && editing.end >= editing.start
    ? previewCharge(engine.model, toDay(editing.start), toDay(editing.end)) : null;
  const errors: string[] = [];
  if (editing) {
    if (!editing.start || !isValidISO(editing.start)) errors.push("Choose a valid start date.");
    else if (!editing.end || !isValidISO(editing.end)) errors.push("Choose a valid end date.");
    else if (editing.end < editing.start) errors.push("End date cannot be before the start date.");
    else if (store.leave.some((l) => l.id !== editing.id && l.start === editing.start && l.end === editing.end && l.type === (editing.type ?? "annual"))) errors.push("An identical leave entry already exists.");
  }

  function save() {
    if (!editing || errors.length) return;
    const data = { start: editing.start!, end: editing.end!, type: (editing.type ?? "annual") as LeaveType, status: (editing.status ?? "planned") as LeaveStatus, notes: editing.notes };
    if (editing.id) store.updateLeave(editing.id, data); else store.addLeave(data);
    setEditing(null);
    toast(editing.id ? "Leave updated" : "Leave added");
  }

  return (
    <>
      <PageHeader title="My leave plan" subtitle={`Balance and entries for ${engine.year}.`}
        actions={<Button variant="primary" onClick={() => setEditing({ type: "annual", status: "planned" })}><CalendarPlus size={15} /> Add leave</Button>} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {[
          ["Remaining", fmt(b.remaining), b.overdrawn ? "text-danger" : ""],
          ["Approved", fmt(b.usedApproved), ""], ["Pending", fmt(b.usedPending), "text-pending"], ["Planned", fmt(b.usedPlanned), ""],
          ["Used before tracking", fmt(b.openingUsed), ""],
        ].map(([l, v, c]) => <Card key={l} className="p-4"><p className="text-xs text-muted">{l}</p><p className={clsx("text-2xl font-semibold tabular-nums", c)}>{v}</p></Card>)}
      </div>
      {b.overdrawn && <p role="alert" className="mt-3 rounded-lg bg-dangersoft p-3 text-sm text-danger">Your planned leave exceeds your balance by {fmt(-b.remaining)} day(s).</p>}
      {b.pool === 0 && <p className="mt-3 rounded-lg bg-pendingsoft p-3 text-sm">No leave entitlement set for {engine.year}. Add it in Settings to see an accurate balance.</p>}

      <Card className="mt-5 p-5">
        <h2 className="mb-3 font-semibold">Usage by month</h2>
        <div className="flex h-28 items-end gap-2">
          {byMonth.map((v, i) => (
            <div key={i} className="flex flex-1 flex-col items-center gap-1">
              <span className="text-[10px] text-muted tabular-nums">{v ? fmt(v) : ""}</span>
              <div className="w-full rounded-t bg-accent/80" style={{ height: `${(v / maxM) * 72}px`, minHeight: v ? 3 : 0 }} />
              <span className="text-[10px] text-muted">{MONTH_SHORT[i]}</span>
            </div>
          ))}
        </div>
      </Card>

      <div className="no-print mt-5 flex flex-wrap items-center gap-2">
        <span className="text-sm text-muted">{sel.length ? `${sel.length} selected` : "All entries"}:</span>
        <Button size="sm" onClick={() => { download(`leave-${engine.year}.ics`, buildICS(leaveToICS(exportSet), "My leave"), "text/calendar"); toast("ICS exported"); }}><Download size={14} /> ICS</Button>
        <Button size="sm" onClick={async () => { download(`leave-plan-${engine.year}.pdf`, await buildPlanPDF(engine, exportSet, store.name), "application/pdf"); toast("PDF downloaded"); }}><FileText size={14} /> PDF</Button>
        <Button size="sm" onClick={async () => { const ok = await copyText(exportSet.map((l) => (l.start === l.end ? l.start : `${l.start} to ${l.end}`)).join("\n")); toast(ok ? "Dates copied" : "Clipboard unavailable", ok ? "ok" : "error"); }}><ClipboardCopy size={14} /> Copy dates</Button>
      </div>

      <div className="mt-4 space-y-5">
        {yearLeave.length === 0 && <EmptyState icon={<CalendarPlus size={22} />} title="No leave yet" body="Add leave manually, or let the optimizer suggest the most efficient dates." action={<Button variant="primary" onClick={() => setEditing({ type: "annual", status: "planned" })}>Add leave</Button>} />}
        {groups.map((g) => {
          const items = yearLeave.filter((l) => l.status === g.status);
          if (!items.length) return null;
          return (
            <section key={g.status}>
              <h2 className="mb-2 text-sm font-semibold text-muted">{g.label} · {items.length}</h2>
              <Card className="divide-y divide-line">
                {items.map((l) => (
                  <div key={l.id} className="flex flex-wrap items-center gap-3 p-3.5">
                    <input type="checkbox" aria-label="Select for export" checked={checked.has(l.id)} onChange={(e) => { const n = new Set(checked); if (e.target.checked) n.add(l.id); else n.delete(l.id); setChecked(n); }} />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium">{l.start === l.end ? formatISO(l.start, { weekday: true, year: true }) : `${formatISO(l.start, { weekday: true })} → ${formatISO(l.end, { weekday: true, year: true })}`}</p>
                      <p className="text-xs text-muted">{l.type} · {fmt(chargeOf(l))} day(s) deducted{l.notes ? ` · ${l.notes}` : ""}</p>
                    </div>
                    <Badge tone={TONE[l.status]}>{l.status}</Badge>
                    {l.status !== "approved" && <Button size="sm" onClick={() => { store.updateLeave(l.id, { status: "approved" }); toast("Marked approved"); }}>Mark approved</Button>}
                    {l.status === "approved" && <Button size="sm" variant="ghost" onClick={() => store.updateLeave(l.id, { status: "pending" })}>Mark pending</Button>}
                    <Button size="sm" variant="ghost" aria-label="Edit" onClick={() => setEditing(l)}><Pencil size={14} /></Button>
                    <Button size="sm" variant="ghost" aria-label="Delete" onClick={() => { store.removeLeave(l.id); toast("Leave deleted"); }}><Trash2 size={14} /></Button>
                  </div>
                ))}
              </Card>
            </section>
          );
        })}

        <section>
          <h2 className="mb-2 text-sm font-semibold text-muted">Suggested · {result.plan.length}</h2>
          {result.plan.length === 0 ? <p className="text-sm text-muted">No suggestions right now.</p> : (
            <Card className="divide-y divide-line">
              {result.plan.map((r) => (
                <div key={r.key} className="flex flex-wrap items-center gap-3 p-3.5">
                  <div className="min-w-0 flex-1"><p className="text-sm font-medium">{r.title}</p><p className="text-xs text-muted">{r.leaveDates.length > 3 ? `${r.leaveStart} → ${r.leaveEnd}` : r.leaveDates.join(", ")} · {fmt(r.cost)} leave → {r.totalDays} days off</p></div>
                  <Button size="sm" variant="primary" onClick={() => addRec(r)}>Add to plan</Button>
                  <Button size="sm" variant="ghost" onClick={() => store.reject(r.key)}>Reject</Button>
                </div>
              ))}
            </Card>
          )}
        </section>

        {store.rejectedRecs.length > 0 && (
          <section>
            <h2 className="mb-2 text-sm font-semibold text-muted">Rejected suggestions · {store.rejectedRecs.length}</h2>
            <Card className="divide-y divide-line">
              {store.rejectedRecs.map((k) => (
                <div key={k} className="flex items-center justify-between p-3 text-sm"><span className="text-muted">{k.replace("_", " → ")}</span>
                  <Button size="sm" variant="ghost" onClick={() => store.unreject(k)}><Undo2 size={13} /> Restore</Button></div>
              ))}
            </Card>
          </section>
        )}
      </div>

      <Modal open={!!editing} onClose={() => setEditing(null)} title={editing?.id ? "Edit leave" : "Add leave"}>
        {editing && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <Field label="From"><Input type="date" value={editing.start ?? ""} onChange={(e) => setEditing({ ...editing, start: e.target.value, end: editing.end && editing.end >= e.target.value ? editing.end : e.target.value })} /></Field>
              <Field label="To (inclusive)"><Input type="date" value={editing.end ?? ""} min={editing.start} onChange={(e) => setEditing({ ...editing, end: e.target.value })} /></Field>
              <Field label="Type"><Select value={editing.type ?? "annual"} onChange={(e) => setEditing({ ...editing, type: e.target.value as LeaveType })}><option value="annual">Annual</option><option value="optional">Optional holiday</option><option value="sick">Sick</option><option value="unpaid">Unpaid</option><option value="other">Other</option></Select></Field>
              <Field label="Status"><Select value={editing.status ?? "planned"} onChange={(e) => setEditing({ ...editing, status: e.target.value as LeaveStatus })}><option value="planned">Planned</option><option value="pending">Pending</option><option value="approved">Approved</option></Select></Field>
            </div>
            <Field label="Notes"><Textarea rows={2} value={editing.notes ?? ""} onChange={(e) => setEditing({ ...editing, notes: e.target.value })} /></Field>
            {errors.map((e) => <p key={e} className="text-sm text-danger">{e}</p>)}
            {preview && !errors.length && (
              <p className="rounded-lg bg-surface2 p-3 text-sm">
                {[...preview.entries()].map(([y, n]) => `${fmt(n)} day(s) from ${y}`).join(" + ") || "No leave days"} would be deducted. Weekends{store.policy.holidaysConsumeLeave ? "" : ", eligible holidays"} and shutdown days are free.
              </p>
            )}
            <div className="flex justify-end gap-2"><Button onClick={() => setEditing(null)}>Cancel</Button><Button variant="primary" disabled={errors.length > 0} onClick={save}>Save</Button></div>
          </div>
        )}
      </Modal>
    </>
  );
}
