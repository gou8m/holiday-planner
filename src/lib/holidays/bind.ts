import { COUNTRIES, regionName } from "../countries";
import type { CalendarRef, ClientRef, Holiday, LocationRef, ProviderResult, RawHoliday } from "../types";

/** Does a (possibly regional) holiday apply to a user's region? */
export function appliesToRegion(h: RawHoliday, region?: string): boolean {
  if (h.regions === null) return true;
  if (!region) return false; // regional holiday but user gave no region → don't assume
  return h.regions.includes(region);
}

export function calendarLabel(country: string, region?: string): string {
  const c = COUNTRIES[country] ?? country;
  const r = regionName(country, region);
  return r && r !== "Other" ? `${r}, ${c}` : c;
}

export function buildCalendars(work: LocationRef[], clients: ClientRef[]): CalendarRef[] {
  const out: CalendarRef[] = [];
  const seen = new Set<string>();
  for (const w of work) {
    const id = `work:${w.country}:${w.region ?? "*"}`;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({ id, role: "work", country: w.country, region: w.region, label: `${calendarLabel(w.country, w.region)} (work location)` });
  }
  for (const c of clients) {
    const id = `client:${c.country}:${c.region ?? "*"}`;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({ id, role: "client", country: c.country, region: c.region, label: `${c.label?.trim() || calendarLabel(c.country, c.region)} (client)` });
  }
  return out;
}

export const COMPANY_CALENDAR: CalendarRef = {
  id: "company:default",
  role: "company",
  country: "XX",
  label: "Company calendar",
};

/** Bind raw provider holidays to a user calendar, filtering by the calendar's region. */
export function bindHolidays(cal: CalendarRef, results: ProviderResult[]): Holiday[] {
  const out: Holiday[] = [];
  for (const r of results) {
    if (r.country !== cal.country) continue;
    for (const raw of r.holidays) {
      if (!appliesToRegion(raw, cal.region)) continue;
      out.push({ ...raw, id: `${cal.id}|${raw.key}`, calendarId: cal.id, year: r.year });
    }
  }
  return out;
}
