import type { ISODate } from "../dates";
import type { ProviderResult, RawHoliday } from "../types";
import { type HolidayProvider, emptyResult, slug } from "./types";

const URL = "https://www.gov.uk/bank-holidays.json";
const DIVISIONS: Record<string, string[]> = {
  "england-and-wales": ["GB-ENG", "GB-WLS"],
  scotland: ["GB-SCT"],
  "northern-ireland": ["GB-NIR"],
};
const ALL = ["GB-ENG", "GB-WLS", "GB-SCT", "GB-NIR"];

interface GovUkDoc {
  [division: string]: { events: { title: string; date: string; notes?: string }[] };
}

/** Official UK government bank-holiday feed (England & Wales, Scotland, Northern Ireland). */
export const govUkProvider: HolidayProvider = {
  id: "gov-uk",
  name: "GOV.UK bank holidays",
  supports: (c) => c === "GB",
  async fetch(country, year, fetchImpl): Promise<ProviderResult> {
    const res = emptyResult(this.id, country, year);
    const r = await fetchImpl(URL, { next: { revalidate: 86_400 } });
    if (!r.ok) throw new Error(`GOV.UK responded ${r.status}`);
    const doc = (await r.json()) as GovUkDoc;
    const merged = new Map<string, { title: string; date: ISODate; notes: string; regions: Set<string> }>();
    for (const [division, regions] of Object.entries(DIVISIONS)) {
      for (const ev of doc[division]?.events ?? []) {
        if (!ev.date.startsWith(String(year))) continue;
        const k = `${ev.date}|${ev.title}`;
        const m = merged.get(k) ?? { title: ev.title, date: ev.date, notes: ev.notes ?? "", regions: new Set<string>() };
        regions.forEach((x) => m.regions.add(x));
        merged.set(k, m);
      }
    }
    const holidays: RawHoliday[] = [...merged.values()].map((m) => {
      const regions = ALL.every((x) => m.regions.has(x)) ? null : [...m.regions];
      const substitute = /substitute/i.test(m.title) || /substitute/i.test(m.notes);
      return {
        key: `gov-uk:GB:${m.date}:${slug(m.title)}`,
        name: m.title,
        date: m.date,
        country,
        regions,
        category: "bank",
        mandatory: true,
        verification: "confirmed",
        sourceType: "official",
        source: "GOV.UK – UK bank holidays",
        sourceUrl: "https://www.gov.uk/bank-holidays",
        notes: substitute ? "Substitute day: the statutory date falls on a weekend." : m.notes || undefined,
      };
    });
    res.holidays = holidays.sort((a, b) => a.date.localeCompare(b.date));
    res.status = holidays.length === 0 ? "empty" : "ok";
    if (holidays.length === 0) res.warnings.push(`GOV.UK has not published bank holidays for ${year} yet.`);
    return res;
  },
};
