import { describe, expect, it } from "vitest";
import { enumerateCandidates, selectBest, type Recommendation } from "@/lib/engine/optimizer";
import { toDay, yearEndExclusive, yearStart } from "@/lib/dates";
import { WORK_CAL, hol, model, prefs } from "./helpers";

function rng(seed: number) {
  let s = seed;
  return () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
}

function brute(c: Recommendation[], budget: number): number {
  let best = 0;
  const n = c.length;
  for (let mask = 0; mask < 1 << n; mask++) {
    const pick = c.filter((_, i) => mask & (1 << i));
    const cost = pick.reduce((s, p) => s + p.cost, 0);
    if (cost > budget + 1e-9) continue;
    let ok = true;
    for (let i = 0; i < pick.length && ok; i++) for (let j = i + 1; j < pick.length; j++) if (pick[i].start < pick[j].end && pick[j].start < pick[i].end) ok = false;
    if (ok) best = Math.max(best, pick.reduce((s, p) => s + p.score, 0));
  }
  return best;
}

describe("DP selection is optimal", () => {
  it("matches exhaustive search on random calendars / budgets", () => {
    const rand = rng(42);
    for (let t = 0; t < 12; t++) {
      const holidays = Array.from({ length: 10 }, (_, i) => {
        const day = 1 + Math.floor(rand() * 360);
        const iso = new Date((yearStart(2027) + day) * 86400000).toISOString().slice(0, 10);
        return hol(WORK_CAL, iso, `H${i}`);
      });
      const m = model({ holidays });
      const budget = [1, 2, 3.5, 5][t % 4];
      const cands = enumerateCandidates(m, 2027, budget, prefs({ mode: "custom-budget" })).filter((c) => c.cost <= budget);
      const subset = cands.sort((a, b) => b.score - a.score).slice(0, 15);
      const dp = selectBest(subset, budget, yearStart(2027) - 21, yearEndExclusive(2027) + 21);
      const dpScore = dp.reduce((s, p) => s + p.score, 0);
      expect(dpScore).toBeCloseTo(brute(subset, budget), 6);
      expect(toDay("2027-01-01")).toBeGreaterThan(0);
    }
  });
});
