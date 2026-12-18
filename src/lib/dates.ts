/**
 * Date-only helpers.
 *
 * All holiday / leave maths uses ISO date strings ("YYYY-MM-DD") at the edges and
 * integer "day numbers" (days since 1970-01-01, UTC) internally. No local-time
 * Date objects are ever used for calendar maths, so DST / timezone shifts cannot
 * move a date. Intervals are half-open [start, end) internally.
 */

export type ISODate = string;
export type DayNum = number;

const MS_PER_DAY = 86_400_000;
const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isValidISO(s: string): boolean {
  const m = ISO_RE.exec(s);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

export function toDay(iso: ISODate): DayNum {
  const m = ISO_RE.exec(iso);
  if (!m) throw new Error(`Invalid ISO date: ${iso}`);
  const t = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Math.round(t / MS_PER_DAY);
}

export function fromDay(n: DayNum): ISODate {
  const d = new Date(n * MS_PER_DAY);
  const y = d.getUTCFullYear();
  return `${String(y).padStart(4, "0")}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

/** 0 = Sunday … 6 = Saturday */
export function weekdayOf(n: DayNum): number {
  return (((n + 4) % 7) + 7) % 7; // 1970-01-01 was a Thursday (4)
}

export function yearOf(n: DayNum): number {
  return new Date(n * MS_PER_DAY).getUTCFullYear();
}

export function monthOf(n: DayNum): number {
  return new Date(n * MS_PER_DAY).getUTCMonth(); // 0-11
}

export function isLeapYear(y: number): boolean {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

export function daysInYear(y: number): number {
  return isLeapYear(y) ? 366 : 365;
}

export function yearStart(y: number): DayNum {
  return Math.round(Date.UTC(y, 0, 1) / MS_PER_DAY);
}

/** Exclusive end: first day of next year. */
export function yearEndExclusive(y: number): DayNum {
  return yearStart(y + 1);
}

export function monthStart(y: number, m: number): DayNum {
  return Math.round(Date.UTC(y, m, 1) / MS_PER_DAY);
}

export function daysInMonth(y: number, m: number): number {
  return monthStart(m === 11 ? y + 1 : y, m === 11 ? 0 : m + 1) - monthStart(y, m);
}

/** Inclusive ISO range -> half-open day range. */
export function inclusiveToHalfOpen(startISO: ISODate, endISO: ISODate): [DayNum, DayNum] {
  return [toDay(startISO), toDay(endISO) + 1];
}

export function* eachDay(start: DayNum, endExclusive: DayNum): Generator<DayNum> {
  for (let d = start; d < endExclusive; d++) yield d;
}

/** "Today" as an ISO date in the given IANA time zone. */
export function todayISO(timeZone?: string, now: Date = new Date()): ISODate {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(now);
    if (isValidISO(parts)) return parts;
  } catch {
    /* fall through */
  }
  return fromDay(Math.floor((now.getTime() - now.getTimezoneOffset() * 60_000) / MS_PER_DAY));
}

export const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const WEEKDAY_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const MONTH_LONG = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
export const MONTH_SHORT = MONTH_LONG.map((m) => m.slice(0, 3));

export function formatDay(n: DayNum, opts: { weekday?: boolean; year?: boolean } = {}): string {
  const d = new Date(n * MS_PER_DAY);
  const base = `${d.getUTCDate()} ${MONTH_SHORT[d.getUTCMonth()]}`;
  const wd = opts.weekday ? `${WEEKDAY_SHORT[weekdayOf(n)]}, ` : "";
  const yr = opts.year ? ` ${d.getUTCFullYear()}` : "";
  return `${wd}${base}${yr}`;
}

export function formatISO(iso: ISODate, opts: { weekday?: boolean; year?: boolean } = {}): string {
  return formatDay(toDay(iso), opts);
}

/** Format a break range like "22 Dec – 4 Jan" (half-open end converted to inclusive). */
export function formatRange(startDay: DayNum, endExclusive: DayNum, withYear = false): string {
  const last = endExclusive - 1;
  if (last <= startDay) return formatDay(startDay, { year: withYear });
  return `${formatDay(startDay, { year: withYear && yearOf(startDay) !== yearOf(last) })} – ${formatDay(last, { year: withYear })}`;
}
