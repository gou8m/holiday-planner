import type { HolidayCategory, ProviderResult, RawHoliday } from "../types";
import { type HolidayProvider, emptyResult, slug } from "./types";

interface NagerHoliday {
  date: string;
  localName: string;
  name: string;
  countryCode: string;
  global: boolean;
  counties: string[] | null;
  types: string[];
}

const SUBDIVIDED = new Set(["US", "AU", "CA", "DE", "IN", "BR", "CH", "ES", "IT", "MX", "AT"]);

function categorise(h: NagerHoliday, country: string): { category: HolidayCategory; mandatory: boolean } {
  const t = new Set(h.types);
  if (t.has("Public")) {
    if (h.global) return { category: t.has("Bank") && t.size === 1 ? "bank" : "national", mandatory: true };
    return { category: SUBDIVIDED.has(country) ? "state" : "regional", mandatory: true };
  }
  if (t.has("Bank")) return { category: "bank", mandatory: true };
  if (t.has("Optional")) return { category: "optional", mandatory: false };
  // Observance / Authorities / School: not a guaranteed day off
  return { category: "observance", mandatory: false };
}

/** Nager.Date – open public-holiday API covering ~100 countries with subdivision codes. */
export const nagerProvider: HolidayProvider = {
  id: "nager",
  name: "Nager.Date",
  supports: () => true,
  async fetch(country, year, fetchImpl): Promise<ProviderResult> {
    const res = emptyResult(this.id, country, year);
    const r = await fetchImpl(`https://date.nager.at/api/v3/PublicHolidays/${year}/${country}`, {
      next: { revalidate: 86_400 },
    });
    if (r.status === 204 || r.status === 404) {
      res.warnings.push(`Nager.Date has no data for ${country} ${year}.`);
      return res;
    }
    if (!r.ok) throw new Error(`Nager.Date responded ${r.status}`);
    const list = (await r.json()) as NagerHoliday[];
    const holidays: RawHoliday[] = list.map((h) => {
      const { category, mandatory } = categorise(h, country);
      return {
        key: `nager:${country}:${h.date}:${slug(h.name)}`,
        name: h.name,
        localName: h.localName !== h.name ? h.localName : undefined,
        date: h.date,
        country,
        regions: h.global ? null : h.counties,
        category,
        mandatory,
        verification: "confirmed",
        sourceType: "provider",
        source: "Nager.Date public holiday API",
        sourceUrl: "https://date.nager.at",
      };
    });
    res.holidays = holidays;
    res.status = holidays.length === 0 ? "empty" : "ok";
    return res;
  },
};
