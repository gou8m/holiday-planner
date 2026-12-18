import { countryName } from "../countries";
import type { CalendarDataIssue, CalendarRef, ProviderResult } from "../types";

export const resultKey = (country: string, year: number) => `${country}:${year}`;

/**
 * Turn provider results into user-visible warnings. A missing / failed / partial calendar
 * must never be treated as "no holidays" without telling the user.
 */
export function collectIssues(
  calendars: CalendarRef[],
  results: Record<string, ProviderResult | undefined>,
  years: number[],
  opts: { staleKeys?: ReadonlySet<string> } = {},
): CalendarDataIssue[] {
  const issues: CalendarDataIssue[] = [];
  for (const cal of calendars) {
    if (cal.role === "company") continue;
    for (const year of years) {
      const k = resultKey(cal.country, year);
      const r = results[k];
      const name = `${countryName(cal.country)} ${year}`;
      if (!r) {
        issues.push({ calendarId: cal.id, country: cal.country, year, severity: "warning", message: `Holiday data for ${name} has not loaded yet.` });
        continue;
      }
      if (r.status === "failed") {
        issues.push({
          calendarId: cal.id, country: cal.country, year, severity: "error",
          message: `Could not load holidays for ${name}. Days that might be holidays are being treated as working days until data loads.`,
        });
      } else if (r.status === "empty") {
        issues.push({
          calendarId: cal.id, country: cal.country, year, severity: "warning",
          message: `${name}: no holidays published yet. They may still be announced – check back later or add them manually.`,
        });
      } else if (r.status === "partial") {
        issues.push({ calendarId: cal.id, country: cal.country, year, severity: "warning", message: `${name}: ${r.warnings.at(-1) ?? "data may be incomplete."}` });
      }
      if (opts.staleKeys?.has(k)) {
        issues.push({ calendarId: cal.id, country: cal.country, year, severity: "warning", message: `${name}: live data unavailable, showing a previously saved copy.` });
      }
    }
  }
  return issues;
}
