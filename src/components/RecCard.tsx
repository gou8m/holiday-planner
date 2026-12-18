"use client";

import clsx from "clsx";
import { Check, Eye, Plus, X } from "lucide-react";
import { Badge, Button, Card, fmt, Tip } from "./ui";
import { formatRange } from "@/lib/dates";
import type { Recommendation } from "@/lib/engine/optimizer";
import { useStore } from "@/lib/store";
import { toDay } from "@/lib/dates";
import type { Engine } from "./../lib/useEngine";
import { useToast } from "./ui";

export function useAddRecommendation(engine: Engine) {
  const store = useStore();
  const toast = useToast();
  return (rec: Recommendation) => {
    const covered = rec.leaveDates.every((d) => engine.model.info(toDay(d)).leave);
    if (covered) return toast("Those days are already in your leave plan", "error");
    store.addLeave({ start: rec.leaveStart, end: rec.leaveEnd, type: "annual", status: "planned", fromRecommendation: rec.key, notes: rec.title });
    if (store.selectedRecs.includes(rec.key)) store.toggleSelected(rec.key);
    toast(`Added ${fmt(rec.cost)} leave day${rec.cost === 1 ? "" : "s"} to your plan`);
  };
}

export function RecCard({ rec, selected, conflict, inPlan, onView, onAdd, onToggle, onReject, alternatives }: {
  rec: Recommendation; selected?: boolean; conflict?: boolean; inPlan?: boolean;
  onView?: () => void; onAdd?: () => void; onToggle?: () => void; onReject?: () => void; alternatives?: number;
}) {
  return (
    <Card className={clsx("p-5", selected && "ring-2 ring-accent", conflict && "ring-2 ring-danger")}>
      <div className="flex flex-col items-center gap-2 text-center">
        <Badge tone={rec.efficiency >= 3 ? "green" : "indigo"}><Tip text="Total days off ÷ leave days used">{rec.efficiency.toFixed(1)}× efficiency</Tip></Badge>
        <h3 className="font-semibold">{rec.title}</h3>
        <p className="text-sm text-muted">{formatRange(rec.start, rec.end, true)}</p>
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
        <dt className="text-muted">Consecutive days off</dt><dd className="text-right font-medium tabular-nums">{rec.totalDays}</dd>
        <dt className="text-muted">Leave required</dt><dd className="text-right font-medium tabular-nums">{fmt(rec.cost)} day{rec.cost === 1 ? "" : "s"}</dd>
        <dt className="text-muted">Public holidays</dt><dd className="text-right tabular-nums">{rec.holidayDays}</dd>
        <dt className="text-muted">Weekend days</dt><dd className="text-right tabular-nums">{rec.weekendDays}</dd>
        {rec.existingLeaveDays > 0 && <><dt className="text-muted">Already booked</dt><dd className="text-right tabular-nums">{rec.existingLeaveDays}</dd></>}
        {rec.shutdownDays > 0 && <><dt className="text-muted">Shutdown days</dt><dd className="text-right tabular-nums">{rec.shutdownDays}</dd></>}
      </dl>
      <p className="mt-2 text-xs text-muted">Apply for: {rec.leaveDates.length > 4 ? `${rec.leaveDates[0]} … ${rec.leaveDates.at(-1)} (${rec.leaveDates.length} days)` : rec.leaveDates.join(", ")}</p>
      {conflict && <p className="mt-2 text-xs font-medium text-danger">This overlaps another selection or exceeds the budget.</p>}
      <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
        {onView && <Button size="sm" onClick={onView}><Eye size={14} /> View dates</Button>}
        {onAdd && <Button size="sm" variant="primary" disabled={inPlan} onClick={onAdd}><Plus size={14} /> {inPlan ? "In plan" : "Add to plan"}</Button>}
        {onToggle && <Button size="sm" variant={selected ? "primary" : "secondary"} onClick={onToggle} aria-pressed={selected}><Check size={14} /> {selected ? "Selected" : "Select"}</Button>}
        {onReject && <Button size="sm" variant="ghost" onClick={onReject}><X size={14} /> Reject</Button>}
        {alternatives ? <span className="basis-full text-center text-xs text-muted">+{alternatives} similar options</span> : null}
      </div>
    </Card>
  );
}
