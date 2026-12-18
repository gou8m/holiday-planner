"use client";

import clsx from "clsx";
import { type DayNum, MONTH_LONG, WEEKDAY_SHORT, daysInMonth, formatDay, monthStart, weekdayOf, yearOf, yearStart, yearEndExclusive } from "@/lib/dates";
import type { DayInfo } from "@/lib/engine/model";
import type { CalendarModel } from "@/lib/engine/model";
import type { CalendarRef } from "@/lib/types";

export interface Layers {
  work: boolean;
  client: boolean;
  company: boolean;
  weekends: boolean;
  leave: boolean;
  suggested: boolean;
}
export const ALL_LAYERS: Layers = { work: true, client: true, company: true, weekends: true, leave: true, suggested: true };

export const LEGEND = [
  { key: "work", label: "Work-location holiday", cls: "bg-holidaysoft border-holiday/50" },
  { key: "client", label: "Client holiday", cls: "bg-clientsoft border-client/50" },
  { key: "company", label: "Company holiday / shutdown", cls: "bg-companysoft border-company/50" },
  { key: "weekends", label: "Weekend", cls: "bg-surface2 border-line" },
  { key: "approved", label: "Approved leave", cls: "bg-accent border-accent" },
  { key: "pending", label: "Pending leave", cls: "bg-pendingsoft border-pending" },
  { key: "planned", label: "Planned leave", cls: "bg-accentsoft border-accent/60" },
  { key: "suggested", label: "Suggested leave", cls: "border-dashed border-accent bg-surface" },
];

export function roleOf(info: DayInfo, cals: Map<string, CalendarRef>): "work" | "client" | "company" | null {
  const h = info.eligible.find((e) => !e.halfDay) ?? info.eligible[0];
  if (!h) return null;
  return cals.get(h.holiday.calendarId)?.role ?? "work";
}

export function dayStyle(info: DayInfo, layers: Layers, cals: Map<string, CalendarRef>, suggested: boolean) {
  const role = roleOf(info, cals);
  let cls = "border-transparent text-ink";
  let kind = "working";
  if (info.leave && layers.leave) {
    kind = "leave-" + info.leave.status;
    cls = info.leave.status === "approved" ? "bg-accent text-accentfg border-accent" : info.leave.status === "pending" ? "bg-pendingsoft text-pending border-pending" : "bg-accentsoft text-accent border-accent/60";
  } else if (info.fullHoliday && role && layers[role]) {
    kind = "holiday";
    cls = role === "work" ? "bg-holidaysoft text-holiday border-holiday/50" : role === "client" ? "bg-clientsoft text-client border-client/50" : "bg-companysoft text-company border-company/50";
  } else if (info.shutdown && layers.company) {
    kind = "shutdown";
    cls = "bg-companysoft text-company border-company/50";
  } else if (suggested && layers.suggested) {
    kind = "suggested";
    cls = "border-dashed border-accent bg-surface text-accent";
  } else if (!info.scheduledWorking && layers.weekends) {
    kind = "weekend";
    cls = "bg-surface2 text-muted border-transparent";
  } else if (info.halfHoliday) {
    kind = "half";
    cls = "border-holiday/50 text-holiday";
  }
  return { cls, kind };
}

function describe(info: DayInfo): string {
  const parts = [formatDay(info.day, { weekday: true, year: true })];
  if (info.eligible.length) parts.push(info.eligible.map((e) => e.name).join(", "));
  if (info.leave) parts.push(`leave (${info.leave.status})`);
  if (!info.scheduledWorking) parts.push("weekend");
  return parts.join(" – ");
}

interface Props {
  model: CalendarModel;
  calendars: CalendarRef[];
  layers: Layers;
  suggested: Set<DayNum>;
  onPick: (d: DayNum) => void;
  today: DayNum;
  selected?: DayNum | null;
}

function Month({ year, month, model, cals, layers, suggested, onPick, today, selected, large }: Omit<Props, "calendars"> & { year: number; month: number; cals: Map<string, CalendarRef>; large?: boolean }) {
  const start = monthStart(year, month);
  const lead = (weekdayOf(start) + 6) % 7; // Monday-first grid
  const n = daysInMonth(year, month);
  const cells: (DayNum | null)[] = [...Array(lead).fill(null), ...Array.from({ length: n }, (_, i) => start + i)];
  return (
    <div>
      <div className={clsx("mb-2 text-center font-semibold", large ? "text-base" : "text-sm")}>{MONTH_LONG[month]}</div>
      <div className="grid grid-cols-7 gap-0.5 text-center">
        {[1, 2, 3, 4, 5, 6, 0].map((w) => <div key={w} className={clsx("pb-1 text-muted", large ? "text-xs" : "text-[10px]")}>{WEEKDAY_SHORT[w].slice(0, large ? 3 : 1)}</div>)}
        {cells.map((d, i) => {
          if (d === null) return <div key={`b${i}`} />;
          const info = model.info(d);
          const st = dayStyle(info, layers, cals, suggested.has(d));
          return (
            <button key={d} onClick={() => onPick(d)} title={describe(info)} aria-label={describe(info)}
              className={clsx("relative grid place-items-center border tabular-nums hover:scale-110 hover:ring-2 hover:ring-accent/40", large ? "aspect-[1/0.85] min-h-11 rounded-[1.1rem] text-sm sm:min-h-14" : "aspect-square rounded-full text-[11px]", st.cls, d === today && "ring-2 ring-ink/70", selected === d && "ring-2 ring-accent")}>
              {new Date(d * 86400000).getUTCDate()}
              {info.events.length > 0 && <span className="absolute bottom-0.5 h-1 w-1 rounded-full bg-pending" />}
              {info.ineligible.length > 0 && st.kind === "working" && <span className="absolute right-0.5 top-0.5 h-1 w-1 rounded-full border border-muted" />}
              {large && info.eligible[0] && <span className="absolute inset-x-0.5 bottom-0.5 hidden truncate text-[9px] leading-none sm:block">{info.eligible[0].name}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function YearView(p: Props & { year: number }) {
  const cals = new Map(p.calendars.map((c) => [c.id, c]));
  return (
    <div className="grid grid-cols-1 gap-x-6 gap-y-6 min-[480px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {Array.from({ length: 12 }, (_, m) => <Month key={m} {...p} cals={cals} month={m} />)}
    </div>
  );
}

export function MonthView(p: Props & { year: number; month: number }) {
  const cals = new Map(p.calendars.map((c) => [c.id, c]));
  return <Month {...p} cals={cals} large />;
}

export function ListView({ model, year, calendars, onPick, showIneligible }: { model: CalendarModel; year: number; calendars: CalendarRef[]; onPick: (d: DayNum) => void; showIneligible: boolean }) {
  const cals = new Map(calendars.map((c) => [c.id, c]));
  const rows = model.evaluated
    .filter((e) => yearOf(Date.parse(e.effectiveDate) / 86400000) === year && (e.eligible || showIneligible))
    .sort((a, b) => a.effectiveDate.localeCompare(b.effectiveDate));
  void yearStart; void yearEndExclusive;
  return (
    <div className="divide-y divide-line">
      {rows.map((e) => {
        const d = Math.round(Date.parse(e.effectiveDate) / 86400000);
        return (
          <button key={e.holiday.id} onClick={() => onPick(d)} className="flex w-full items-center gap-3 py-2.5 text-left hover:bg-surface2">
            <span className="w-24 shrink-0 text-sm tabular-nums text-muted">{formatDay(d, { weekday: true })}</span>
            <span className={clsx("h-2 w-2 shrink-0 rounded-full", e.eligible ? "bg-holiday" : "bg-line")} />
            <span className="min-w-0 flex-1 truncate text-sm font-medium">{e.name}</span>
            <span className="hidden text-xs text-muted sm:block">{cals.get(e.holiday.calendarId)?.label}</span>
            <span className={clsx("text-xs", e.eligible ? "text-holiday" : "text-muted")}>{e.eligible ? "Applies" : "Not applicable"}</span>
          </button>
        );
      })}
      {rows.length === 0 && <p className="py-8 text-center text-sm text-muted">No holidays to show for {year}.</p>}
    </div>
  );
}
