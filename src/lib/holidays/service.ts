"use client";

import { create } from "zustand";
import type { ProviderResult } from "../types";
import { resultKey } from "./issues";

const CACHE_PREFIX = "holidaywise:cache:v1:";

interface DataState {
  results: Record<string, ProviderResult>;
  /** keys currently served from an old saved copy because the live fetch failed */
  stale: Record<string, true>;
  loading: Record<string, true>;
  load: (country: string, year: number, force?: boolean) => Promise<void>;
}

function readCache(key: string): ProviderResult | null {
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + key);
    return raw ? (JSON.parse(raw) as ProviderResult) : null;
  } catch {
    return null;
  }
}
function writeCache(key: string, r: ProviderResult) {
  try {
    localStorage.setItem(CACHE_PREFIX + key, JSON.stringify(r));
  } catch {
    /* quota – ignore */
  }
}

const inflight = new Map<string, Promise<void>>();
const MAX_AGE_MS = 24 * 3600 * 1000;

export const useHolidayData = create<DataState>((set, get) => ({
  results: {},
  stale: {},
  loading: {},
  load: (country, year, force = false) => {
    const key = resultKey(country, year);
    if (country === "XX" || country === "OTHER") return Promise.resolve();
    const existing = get().results[key];
    if (!force && existing && existing.status !== "failed") return Promise.resolve();
    const running = inflight.get(key);
    if (running) return running;

    const cached = readCache(key);
    if (!force && cached && cached.status === "ok" && Date.now() - Date.parse(cached.fetchedAt) < MAX_AGE_MS) {
      set((s) => ({ results: { ...s.results, [key]: cached } }));
      return Promise.resolve();
    }

    set((s) => ({ loading: { ...s.loading, [key]: true } }));
    const p = (async () => {
      try {
        const res = await fetch(`/api/holidays?country=${country}&year=${year}`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as ProviderResult;
        if (data.status === "ok" || data.status === "partial") writeCache(key, data);
        if (data.status === "failed" && cached) throw new Error("provider failed");
        set((s) => {
          const stale = { ...s.stale };
          delete stale[key];
          return { results: { ...s.results, [key]: data }, stale };
        });
      } catch (e) {
        if (cached) {
          // Serve the last good copy but flag it clearly.
          set((s) => ({ results: { ...s.results, [key]: cached }, stale: { ...s.stale, [key]: true } }));
        } else {
          const failed: ProviderResult = {
            country, year, provider: "none", status: "failed", holidays: [],
            warnings: [e instanceof Error ? e.message : "network error"],
            fetchedAt: new Date().toISOString(),
          };
          set((s) => ({ results: { ...s.results, [key]: failed } }));
        }
      } finally {
        inflight.delete(key);
        set((s) => {
          const loading = { ...s.loading };
          delete loading[key];
          return { loading };
        });
      }
    })();
    inflight.set(key, p);
    return p;
  },
}));
