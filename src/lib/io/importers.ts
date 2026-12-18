import { isValidISO, type ISODate } from "../dates";
import type { CalendarRef, Holiday, HolidayCategory } from "../types";
import { parseICS } from "./ics";

export interface ParsedRow { name: string; date: ISODate; observedDate?: ISODate; category?: HolidayCategory; halfDay?: boolean }
export interface ParseOutcome { rows: ParsedRow[]; errors: string[] }

const CATS: HolidayCategory[] = ["national", "state", "regional", "religious", "optional", "bank", "company", "custom", "observance"];

/** Accepts ISO (2027-01-26), 26/01/2027, 26-01-2027 or 26 Jan 2027. Ambiguous d/m vs m/d is read as day-first. */
export function normaliseDate(raw: unknown): ISODate | null {
  if (raw instanceof Date && !isNaN(raw.getTime())) {
    // Excel dates come back as local midnight; use local parts to avoid a day shift
    return `${raw.getFullYear()}-${String(raw.getMonth() + 1).padStart(2, "0")}-${String(raw.getDate()).padStart(2, "0")}`;
  }
  const s = String(raw ?? "").trim();
  if (isValidISO(s)) return s;
  let m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s);
  if (m) {
    const iso = `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
    return isValidISO(iso) ? iso : null;
  }
  m = /^(\d{1,2})\s+([A-Za-z]{3})[a-z]*\s+(\d{4})$/.exec(s);
  if (m) {
    const mi = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"].indexOf(m[2].toLowerCase());
    if (mi >= 0) {
      const iso = `${m[3]}-${String(mi + 1).padStart(2, "0")}-${m[1].padStart(2, "0")}`;
      return isValidISO(iso) ? iso : null;
    }
  }
  return null;
}

export function splitCSV(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cur = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === "," || c === ";" || c === "\t") { row.push(cur); cur = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cur); cur = "";
      if (row.some((x) => x.trim())) rows.push(row);
      row = [];
    } else cur += c;
  }
  row.push(cur);
  if (row.some((x) => x.trim())) rows.push(row);
  return rows;
}

/** Table rows (CSV or Excel) → holidays. Header row optional: name,date,observed,category,half-day. */
export function parseTable(table: unknown[][]): ParseOutcome {
  const errors: string[] = [];
  const rows: ParsedRow[] = [];
  if (!table.length) return { rows, errors: ["The file is empty."] };
  const head = table[0].map((x) => String(x ?? "").trim().toLowerCase());
  const hasHeader = head.some((h) => /date|name|holiday/.test(h)) && !normaliseDate(table[0][0]) && !normaliseDate(table[0][1]);
  const idx = (re: RegExp, fallback: number) => { const i = head.findIndex((h) => re.test(h)); return hasHeader && i >= 0 ? i : fallback; };
  const iName = idx(/name|holiday|title|summary/, 0), iDate = idx(/^date|original/, 1);
  const iObs = hasHeader ? head.findIndex((h) => /observ/.test(h)) : -1;
  const iCat = hasHeader ? head.findIndex((h) => /categ|type/.test(h)) : -1;
  const iHalf = hasHeader ? head.findIndex((h) => /half/.test(h)) : -1;
  (hasHeader ? table.slice(1) : table).forEach((r, k) => {
    const line = k + (hasHeader ? 2 : 1);
    const name = String(r[iName] ?? "").trim();
    const date = normaliseDate(r[iDate]);
    if (!name) return errors.push(`Row ${line}: missing holiday name.`);
    if (!date) return errors.push(`Row ${line}: “${String(r[iDate] ?? "")}” is not a valid date.`);
    const obs = iObs >= 0 ? normaliseDate(r[iObs]) : null;
    const cat = iCat >= 0 ? (String(r[iCat]).trim().toLowerCase() as HolidayCategory) : undefined;
    rows.push({ name, date, observedDate: obs ?? undefined, category: cat && CATS.includes(cat) ? cat : undefined, halfDay: iHalf >= 0 ? /^(y|yes|true|1)$/i.test(String(r[iHalf]).trim()) : undefined });
  });
  return { rows, errors };
}

export function parseCSVText(text: string): ParseOutcome {
  return parseTable(splitCSV(text.replace(/^﻿/, "")));
}

export function parseICSText(text: string): ParseOutcome {
  const evs = parseICS(text);
  const errors = evs.length ? [] : ["No events were found in this calendar file."];
  return { rows: evs.filter((e) => e.start === e.end || true).map((e) => ({ name: e.summary || "Untitled", date: e.start })), errors };
}

export async function parseExcel(file: File): Promise<ParseOutcome> {
  const { default: readXlsxFile } = await import("read-excel-file/browser");
  const sheets = await readXlsxFile(file);
  const rows = (sheets[0]?.data ?? []) as unknown as unknown[][];
  return parseTable(rows);
}

export function rowsToHolidays(rows: ParsedRow[], cal: CalendarRef, category: HolidayCategory): Holiday[] {
  return rows.map((r) => ({
    key: `user:${cal.id}:${r.date}:${r.name}`,
    id: `${cal.id}|user:${r.date}:${r.name}`,
    calendarId: cal.id,
    name: r.name,
    date: r.date,
    observedDate: r.observedDate,
    country: cal.country,
    regions: null,
    category: r.category ?? category,
    mandatory: (r.category ?? category) !== "optional",
    halfDay: r.halfDay,
    verification: "manual",
    sourceType: "user",
    source: "Added by you",
    year: Number(r.date.slice(0, 4)),
  }));
}
