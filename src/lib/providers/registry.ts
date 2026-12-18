import type { ProviderResult } from "../types";
import { googleIcsProvider } from "./googleIcs";
import { govUkProvider } from "./govuk";
import { nagerProvider } from "./nager";
import type { FetchLike, HolidayProvider } from "./types";

const providers = new Map<string, HolidayProvider>(
  [govUkProvider, nagerProvider, googleIcsProvider].map((p) => [p.id, p]),
);

/** Ordered fallback chain per country. The first provider with data wins. */
const CHAINS: Record<string, string[]> = {
  GB: ["gov-uk", "nager", "google-ics"],
  IN: ["google-ics"],
  AE: ["google-ics"],
  DEFAULT: ["nager", "google-ics"],
};

/** Plug in another provider (e.g. Calendarific, a database, a company API). */
export function registerProvider(p: HolidayProvider) {
  providers.set(p.id, p);
}
export function setProviderChain(country: string, ids: string[]) {
  CHAINS[country] = ids;
}

export function chainFor(country: string): HolidayProvider[] {
  return (CHAINS[country] ?? CHAINS.DEFAULT)
    .map((id) => providers.get(id))
    .filter((p): p is HolidayProvider => !!p && p.supports(country));
}

/**
 * Fetch holidays for a country-year, falling through the provider chain.
 * Never throws: failure is reported through `status: "failed"` so callers can
 * warn the user instead of silently treating missing holidays as working days.
 */
export async function fetchHolidays(country: string, year: number, fetchImpl: FetchLike = fetch): Promise<ProviderResult> {
  const warnings: string[] = [];
  for (const p of chainFor(country)) {
    try {
      const r = await p.fetch(country, year, fetchImpl);
      if (r.status === "ok" || r.status === "partial") {
        r.warnings.unshift(...warnings);
        return assess(r);
      }
      warnings.push(...r.warnings, `${p.name} returned no holidays for ${country} ${year}.`);
    } catch (e) {
      warnings.push(`${p.name} failed: ${e instanceof Error ? e.message : "unknown error"}.`);
    }
  }
  const anyAnswered = warnings.some((w) => /returned no holidays|no data|not published/i.test(w));
  return {
    country,
    year,
    provider: "none",
    status: anyAnswered ? "empty" : "failed",
    holidays: [],
    warnings,
    fetchedAt: new Date().toISOString(),
  };
}

/** Sanity-check provider output: a country-year with only a couple of holidays is suspicious. */
export function assess(r: ProviderResult): ProviderResult {
  const publicCount = r.holidays.filter((h) => h.category !== "observance").length;
  if (r.status === "ok" && publicCount < 3) {
    r.status = "partial";
    r.warnings.push(`Only ${publicCount} public holiday(s) were returned for ${r.country} ${r.year}; the data may be incomplete.`);
  }
  return r;
}
