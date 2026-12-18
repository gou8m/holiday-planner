import { type ISODate, fromDay, isValidISO, toDay } from "../dates";
import type { Holiday, LeaveEntry } from "../types";

export interface ICSEvent {
  start: ISODate;
  /** inclusive last day */
  end: ISODate;
  summary: string;
  description: string;
  status?: string;
}

function unfold(text: string): string[] {
  return text.replace(/\r\n/g, "\n").replace(/\n[ \t]/g, "").split("\n");
}

function unescapeText(s: string): string {
  return s.replace(/\\n/gi, "\n").replace(/\\,/g, ",").replace(/\;/g, ";").replace(/\\\\/g, "\\");
}

function dateValue(v: string): ISODate | null {
  const m = /^(\d{4})(\d{2})(\d{2})/.exec(v.trim());
  if (!m) return null;
  const iso = `${m[1]}-${m[2]}-${m[3]}`;
  return isValidISO(iso) ? iso : null;
}

/** Parse all-day (or dated) events from an iCalendar document. Times are ignored on purpose. */
export function parseICS(text: string): ICSEvent[] {
  const events: ICSEvent[] = [];
  let cur: Partial<ICSEvent> & { dtend?: ISODate; allDayEnd?: boolean } | null = null;
  for (const line of unfold(text)) {
    if (line === "BEGIN:VEVENT") cur = { summary: "", description: "" };
    else if (line === "END:VEVENT") {
      if (cur?.start) {
        let end = cur.start;
        if (cur.dtend) {
          // DTEND for DATE values is exclusive
          const exclusive = cur.allDayEnd ? toDay(cur.dtend) - 1 : toDay(cur.dtend);
          end = fromDay(Math.max(toDay(cur.start), exclusive));
        }
        events.push({
          start: cur.start,
          end,
          summary: cur.summary ?? "",
          description: cur.description ?? "",
          status: cur.status,
        });
      }
      cur = null;
    } else if (cur) {
      const idx = line.indexOf(":");
      if (idx < 0) continue;
      const head = line.slice(0, idx);
      const value = line.slice(idx + 1);
      const name = head.split(";")[0].toUpperCase();
      const isDateOnly = /VALUE=DATE(?!-)/i.test(head) || /^\d{8}$/.test(value.trim());
      if (name === "DTSTART") cur.start = dateValue(value) ?? undefined;
      else if (name === "DTEND") {
        cur.dtend = dateValue(value) ?? undefined;
        cur.allDayEnd = isDateOnly;
      } else if (name === "SUMMARY") cur.summary = unescapeText(value);
      else if (name === "DESCRIPTION") cur.description = unescapeText(value);
      else if (name === "STATUS") cur.status = value;
    }
  }
  return events;
}

/* ---------------- export ---------------- */

function esc(s: string) {
  return s.replace(/\\/g, "\\\\").replace(/;/g, "\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
}
const compact = (iso: ISODate) => iso.replace(/-/g, "");

function fold(line: string): string {
  if (line.length <= 74) return line;
  const parts: string[] = [];
  let rest = line;
  while (rest.length > 74) {
    parts.push(rest.slice(0, 74));
    rest = " " + rest.slice(74);
  }
  parts.push(rest);
  return parts.join("\r\n");
}

export interface ICSExportItem {
  uid: string;
  start: ISODate;
  /** inclusive */
  end: ISODate;
  summary: string;
  description?: string;
  /** minutes before the all-day event to raise an alarm */
  alarmMinutes?: number;
}

export function buildICS(items: ICSExportItem[], calName = "HolidayWise"): string {
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//HolidayWise//EN",
    "CALSCALE:GREGORIAN",
    `X-WR-CALNAME:${esc(calName)}`,
  ];
  for (const it of items) {
    lines.push(
      "BEGIN:VEVENT",
      `UID:${it.uid}@holidaywise`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${compact(it.start)}`,
      `DTEND;VALUE=DATE:${compact(fromDay(toDay(it.end) + 1))}`,
      `SUMMARY:${esc(it.summary)}`,
      "TRANSP:TRANSPARENT",
    );
    if (it.description) lines.push(`DESCRIPTION:${esc(it.description)}`);
    if (it.alarmMinutes) lines.push("BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(it.summary)}`, `TRIGGER:-PT${it.alarmMinutes}M`, "END:VALARM");
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}

export function leaveToICS(leave: LeaveEntry[]): ICSExportItem[] {
  return leave.map((l) => ({
    uid: `leave-${l.id}`,
    start: l.start,
    end: l.end,
    summary: `Leave (${l.status})`,
    description: l.notes,
  }));
}

export function holidaysToICS(items: { holiday: Holiday; date: ISODate; name: string }[]): ICSExportItem[] {
  return items.map((h) => ({
    uid: `hol-${h.holiday.id}`,
    start: h.date,
    end: h.date,
    summary: h.name,
    description: `${h.holiday.country} · ${h.holiday.source}`,
  }));
}
