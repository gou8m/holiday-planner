import { parseICS } from "../io/ics";
import type { ProviderResult, RawHoliday } from "../types";
import { type HolidayProvider, emptyResult, slug } from "./types";

/** Public Google Calendar holiday feeds (country-wide only). */
const FEEDS: Record<string, string> = {
  IN: "en.indian",
  AE: "en.ae",
  SG: "en.singapore",
  US: "en.usa",
  GB: "en.uk",
  AU: "en.australian",
  CA: "en.canadian",
  DE: "en.german",
  FR: "en.french",
};

/**
 * Google's public holiday ICS feeds. Used where Nager.Date has no data (e.g. India, UAE).
 * Each event is labelled "Public holiday" or "Observance"; tentative dates are flagged.
 * These feeds are national only – state-level holidays (e.g. Telangana) must be added
 * by the user via import or manual entry.
 */
export const googleIcsProvider: HolidayProvider = {
  id: "google-ics",
  name: "Google Calendar public holiday feed",
  supports: (c) => c in FEEDS,
  async fetch(country, year, fetchImpl): Promise<ProviderResult> {
    const res = emptyResult(this.id, country, year);
    const id = FEEDS[country];
    const url = `https://calendar.google.com/calendar/ical/${id}%23holiday%40group.v.calendar.google.com/public/basic.ics`;
    const r = await fetchImpl(url, { next: { revalidate: 86_400 } });
    if (!r.ok) throw new Error(`Google Calendar feed responded ${r.status}`);
    const events = parseICS(await r.text());
    const holidays: RawHoliday[] = [];
    for (const ev of events) {
      if (!ev.start.startsWith(String(year))) continue;
      const isPublic = /public holiday/i.test(ev.description);
      const tentative = /tentative|may change/i.test(ev.description);
      holidays.push({
        key: `google-ics:${country}:${ev.start}:${slug(ev.summary)}`,
        name: ev.summary,
        date: ev.start,
        country,
        regions: null,
        category: isPublic ? "national" : "observance",
        mandatory: isPublic,
        verification: tentative ? "estimated" : "confirmed",
        sourceType: "provider",
        source: "Google Calendar public holiday feed",
        sourceUrl: "https://calendar.google.com",
        notes: tentative ? "Date is tentative and may change once officially announced." : undefined,
      });
    }
    res.holidays = holidays;
    res.status = holidays.length === 0 ? "empty" : "ok";
    res.warnings.push("This feed lists national holidays only; state/regional holidays are not included.");
    return res;
  },
};
