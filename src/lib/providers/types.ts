import type { ProviderResult } from "../types";

export type FetchLike = (url: string, init?: RequestInit & { next?: { revalidate?: number } }) => Promise<Response>;

/** A source of holiday data. Providers are interchangeable; see registry.ts. */
export interface HolidayProvider {
  id: string;
  name: string;
  /** Cheap check: can this provider possibly serve this country? */
  supports(country: string): boolean;
  fetch(country: string, year: number, fetchImpl: FetchLike): Promise<ProviderResult>;
}

export function emptyResult(provider: string, country: string, year: number): ProviderResult {
  return { country, year, provider, status: "empty", holidays: [], warnings: [], fetchedAt: new Date().toISOString() };
}

export function slug(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}
