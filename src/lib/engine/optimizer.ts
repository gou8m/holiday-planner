import {
  type DayNum,
  type ISODate,
  MONTH_LONG,
  fromDay,
  monthOf,
  weekdayOf,
  yearEndExclusive,
  yearOf,
  yearStart,
  toDay,
  formatDay,
} from "../dates";
import type { OptimizerMode, PlanningPrefs } from "../types";
import { classifyDay, summariseRange } from "./breaks";
import type { CalendarModel } from "./model";

export interface Recommendation {
  /** `${firstLeaveISO}_${lastLeaveISO}` – stable id used for select / reject. */
  key: string;
  title: string;
  /** First day of the whole break (inclusive). */
  start: DayNum;
  /** Exclusive end of the whole break. */
  end: DayNum;
  /** Days on which the employee must apply for leave (ISO). */
  leaveDates: ISODate[];
  /** First/last leave day (inclusive) – the range to submit. */
  leaveStart: ISODate;
  leaveEnd: ISODate;
  /** Annual leave consumed. */
  cost: number;
  /** Total consecutive days off. */
  totalDays: number;
  holidayDays: number;
  weekendDays: number;
  existingLeaveDays: number;
  shutdownDays: number;
  holidayNames: string[];
  /** total days off per leave day */
  efficiency: number;
  score: number;
  /** True if the break includes a holiday / shutdown / existing leave (not just a weekend bridge). */
  leveraged: boolean;
}

export interface Cluster {
  head: Recommendation;
  alternatives: Recommendation[];
}

export interface OptimizerResult {
  year: number;
  mode: OptimizerMode;
  budget: number;
  /** All viable options, best first, grouped so near-duplicates are folded together. */
  clusters: Cluster[];
  candidateCount: number;
  /** Globally optimal, non-overlapping selection within the budget. */
  plan: Recommendation[];
  planCost: number;
  planDaysOff: number;
  /** Selected recommendation keys that could not be honoured (overlap / over budget). */
  conflicts: string[];
  warnings: string[];
}

export interface OptimizerInput {
  model: CalendarModel;
  year: number;
  /** Maximum leave to spend (already min()'d with remaining balance by caller or here). */
  budget: number;
  prefs: PlanningPrefs;
  rejected?: ReadonlySet<string>;
  /** User-chosen recommendations that must be honoured first (in priority order). */
  selected?: readonly string[];
}

const PAD = 21;
const MAX_CORE_COST = 12;

interface Raw {
  s: DayNum; // break start
  e: DayNum; // break end (exclusive)
  coreStart: DayNum;
  coreEnd: DayNum; // inclusive
  cost: number;
}

function score(mode: OptimizerMode, r: Recommendation, prefs: PlanningPrefs): number {
  const L = r.totalDays;
  const C = r.cost;
  const gain = L - C;
  const ratio = L / C;
  let s: number;
  switch (mode) {
    case "max-consecutive":
      s = L * L;
      break;
    case "min-leave":
      s = gain - 2 * C; // only clearly worthwhile breaks are positive
      break;
    case "long-weekends":
      s = gain + (r.leveraged ? 2 : 0);
      break;
    case "custom-budget":
      s = gain;
      break;
    case "efficiency":
    case "balanced":
    default:
      s = gain * ratio;
  }
  if (prefs.preferLongBreaks) {
    if (L >= 7) s *= 1.3;
  } else if (L <= 5) s *= 1.2;
  return s;
}

function prettyTitle(r: { holidayNames: string[]; start: DayNum; end: DayNum; leveraged: boolean }): string {
  const uniq = [...new Set(r.holidayNames)];
  const startYear = yearOf(r.start);
  const endYear = yearOf(r.end - 1);
  const hasChristmas = uniq.some((n) => /christmas/i.test(n));
  const hasNewYear = uniq.some((n) => /new year/i.test(n));
  if (hasChristmas && (hasNewYear || startYear !== endYear)) return "Christmas & New Year break";
  if (uniq.length === 1) return `${uniq[0]} break`;
  if (uniq.length === 2) return `${uniq[0]} & ${uniq[1]}`;
  if (uniq.length > 2) return `${uniq[0]} + ${uniq.length - 1} more`;
  const mid = r.start + Math.floor((r.end - r.start) / 2);
  return `${MONTH_LONG[monthOf(mid)]} long weekend`;
}

/** Enumerate every distinct break reachable by taking a contiguous run of leave days. */
export function enumerateCandidates(model: CalendarModel, year: number, budget: number, prefs: PlanningPrefs): Recommendation[] {
  const Y0 = yearStart(year);
  const Y1 = yearEndExclusive(year);
  const lo = Y0 - PAD;
  const hi = Y1 + PAD;
  const n = hi - lo;

  const isOff = new Array<boolean>(n);
  const interior = new Array<number>(n); // cost if inside a leave core
  const needsLeave: number[] = []; // indices of working days that must be taken as leave
  const blocked = new Array<boolean>(n);
  const excludedDates = new Set(prefs.excludedDates);
  const excludedMonths = new Set(prefs.excludedMonths);

  for (let i = 0; i < n; i++) {
    const d = lo + i;
    const info = model.info(d);
    isOff[i] = info.isOff;
    if (info.leave) interior[i] = 0;
    else if (info.baseOff) {
      // free day; costs only if the policy says weekends / holidays consume leave
      interior[i] = info.chargeIfLeave;
    } else interior[i] = info.chargeIfLeave; // working day (1 or 0.5)
    const outside = d < Y0 || d >= Y1;
    const wd = weekdayOf(d);
    blocked[i] =
      outside ||
      excludedMonths.has(monthOf(d)) ||
      excludedDates.has(fromDay(d)) ||
      (!prefs.allowMonFri && (wd === 1 || wd === 5));
    if (!info.isOff && info.chargeIfLeave > 0) needsLeave.push(i);
  }

  const prefix = new Array<number>(n + 1).fill(0);
  for (let i = 0; i < n; i++) prefix[i + 1] = prefix[i] + interior[i];

  const maxCore = Math.min(MAX_CORE_COST, budget);
  const raws: Raw[] = [];

  for (let a = 0; a < needsLeave.length; a++) {
    const ia = needsLeave[a];
    if (blocked[ia]) continue;
    for (let b = a; b < needsLeave.length; b++) {
      const ib = needsLeave[b];
      if (blocked[ib]) break; // interior working day not allowed to be leave -> break chain
      const cost = prefix[ib + 1] - prefix[ia];
      if (cost > maxCore + 1e-9) break;
      // any blocked *free-but-consuming* interior day isn't a problem: only working days are blocked
      let s = ia;
      while (s - 1 >= 0 && isOff[s - 1]) s--;
      let e = ib;
      while (e + 1 < n && isOff[e + 1]) e++;
      raws.push({ s: lo + s, e: lo + e + 1, coreStart: lo + ia, coreEnd: lo + ib, cost });
    }
  }

  const minLen = Math.max(1, prefs.minBreakLength);
  const allowPlain = prefs.allowPlainBridges || prefs.mode === "long-weekends";
  const out: Recommendation[] = [];

  for (const r of raws) {
    const leaveDays: DayNum[] = [];
    for (let d = r.coreStart; d <= r.coreEnd; d++) {
      const i = d - lo;
      if (interior[i] > 0 && !model.info(d).leave) leaveDays.push(d);
    }
    if (leaveDays.length === 0) continue;
    const extra = new Set(leaveDays);
    const sum = summariseRange(model, r.s, r.e, extra);
    const total = r.e - r.s;
    if (total < minLen) continue;
    const leveraged = sum.holidayDays + sum.shutdownDays + (sum.leaveDays - leaveDays.length) > 0;
    if (!leveraged && !allowPlain) continue;
    if (total / r.cost < 2 - 1e-9) continue;
    if (prefs.mode === "min-leave" && (r.cost > 2 || total / r.cost < 3.5)) continue;
    if (prefs.mode === "long-weekends" && (r.cost > 1 || total < 3 || total > 5)) continue;

    const leaveISO = leaveDays.map(fromDay);
    const rec: Recommendation = {
      key: `${leaveISO[0]}_${leaveISO[leaveISO.length - 1]}`,
      title: "",
      start: r.s,
      end: r.e,
      leaveDates: leaveISO,
      leaveStart: leaveISO[0],
      leaveEnd: leaveISO[leaveISO.length - 1],
      cost: r.cost,
      totalDays: total,
      holidayDays: sum.holidayDays,
      weekendDays: sum.weekendDays,
      existingLeaveDays: sum.leaveDays - leaveDays.length,
      shutdownDays: sum.shutdownDays,
      holidayNames: sum.holidayNames,
      efficiency: total / r.cost,
      score: 0,
      leveraged,
    };
    rec.title = prettyTitle(rec);
    rec.score = score(prefs.mode, rec, prefs);
    if (rec.score > 0) out.push(rec);
  }
  return out;
}

/** Weighted interval scheduling with a leave budget (0/1 knapsack over disjoint breaks). */
export function selectBest(cands: Recommendation[], budget: number, from: DayNum, to: DayNum): Recommendation[] {
  const B = Math.floor(budget * 2 + 1e-9);
  if (B <= 0 || cands.length === 0) return [];
  const N = to - from;
  const byStart: Recommendation[][] = Array.from({ length: N + 1 }, () => []);
  for (const c of cands) if (c.start >= from && c.end <= to) byStart[c.start - from].push(c);

  const W = B + 1;
  const f = new Float64Array((N + 2) * W); // f[i*W + b]
  const choice = new Int32Array((N + 2) * W).fill(-1);
  const choiceIdx: Recommendation[][] = byStart;

  for (let i = N - 1; i >= 0; i--) {
    for (let b = 0; b <= B; b++) {
      let best = f[(i + 1) * W + b];
      let pick = -1;
      const list = choiceIdx[i];
      for (let k = 0; k < list.length; k++) {
        const c = list[k];
        const u = Math.round(c.cost * 2);
        if (u > b) continue;
        const v = c.score + f[(c.end - from) * W + (b - u)];
        if (v > best + 1e-9) {
          best = v;
          pick = k;
        }
      }
      f[i * W + b] = best;
      choice[i * W + b] = pick;
    }
  }
  const picked: Recommendation[] = [];
  let i = 0;
  let b = B;
  while (i < N) {
    const k = choice[i * W + b];
    if (k >= 0) {
      const c = byStart[i][k];
      picked.push(c);
      b -= Math.round(c.cost * 2);
      i = c.end - from;
    } else i++;
  }
  return picked;
}

function overlaps(a: Recommendation, b: Recommendation) {
  return a.start < b.end && b.start < a.end;
}

export function optimize(input: OptimizerInput): OptimizerResult {
  const { model, year, prefs } = input;
  const rejected = input.rejected ?? new Set<string>();
  const budget = Math.max(0, Math.min(input.budget, prefs.maxLeaveDays ?? Infinity));
  const warnings: string[] = [];
  const Y0 = yearStart(year);
  const Y1 = yearEndExclusive(year);

  const all = enumerateCandidates(model, year, budget, prefs).filter((c) => !rejected.has(c.key));
  // Only candidates that fit the budget are useful.
  const fit = all.filter((c) => c.cost <= budget + 1e-9);

  // Rank: mode score, then more days, then less leave, then ratio, then preferred length.
  const ranked = [...fit].sort(
    (a, b) =>
      b.score - a.score ||
      b.totalDays - a.totalDays ||
      a.cost - b.cost ||
      b.efficiency - a.efficiency ||
      Math.abs(a.totalDays - 9) - Math.abs(b.totalDays - 9),
  );

  // Cluster overlapping options so near-duplicates fold under their best member.
  const clusters: Cluster[] = [];
  for (const r of ranked) {
    const home = clusters.find((c) => overlaps(c.head, r));
    if (home) home.alternatives.push(r);
    else clusters.push({ head: r, alternatives: [] });
  }

  // 1. honour user selections first (priority order), skipping conflicts
  const byKey = new Map(fit.map((c) => [c.key, c]));
  const forced: Recommendation[] = [];
  const conflicts: string[] = [];
  let remaining = budget;
  for (const key of input.selected ?? []) {
    const c = byKey.get(key);
    if (!c) {
      conflicts.push(key);
      continue;
    }
    if (c.cost > remaining + 1e-9 || forced.some((f) => overlaps(f, c))) {
      conflicts.push(key);
      continue;
    }
    forced.push(c);
    remaining -= c.cost;
  }

  // 2. globally optimal fill of the rest of the budget
  const pool = fit.filter((c) => !forced.some((f) => overlaps(f, c)));
  let auto: Recommendation[];
  if (prefs.mode === "balanced") {
    auto = [];
    const quarters: [DayNum, DayNum][] = [0, 1, 2, 3].map((q) => {
      const s = Y0 + Math.round(((Y1 - Y0) * q) / 4);
      const e = q === 3 ? Y1 : Y0 + Math.round(((Y1 - Y0) * (q + 1)) / 4);
      return [s, e];
    });
    let left = remaining;
    let lockedUntil = Y0 - PAD;
    quarters.forEach(([qs, qe], q) => {
      const share = Math.floor((left / (4 - q)) * 2) / 2;
      const qPool = pool.filter((c) => c.start >= lockedUntil && c.leaveStart >= fromDay(qs) && c.leaveStart < fromDay(qe));
      const got = selectBest(qPool, share, Y0 - PAD, Y1 + PAD).filter(
        (c) => !auto.some((a) => overlaps(a, c)),
      );
      for (const g of got) {
        auto.push(g);
        left -= g.cost;
        lockedUntil = Math.max(lockedUntil, g.end);
      }
    });
  } else {
    auto = selectBest(pool, remaining, Y0 - PAD, Y1 + PAD);
  }

  const plan = [...forced, ...auto].sort((a, b) => a.start - b.start);
  const planCost = plan.reduce((s, p) => s + p.cost, 0);
  const planDaysOff = plan.reduce((s, p) => s + p.totalDays, 0);

  if (budget <= 0) warnings.push("No leave budget available – only holidays and weekends are shown.");
  return {
    year,
    mode: prefs.mode,
    budget,
    clusters,
    candidateCount: fit.length,
    plan,
    planCost,
    planDaysOff,
    conflicts,
    warnings,
  };
}

/** Does classifying a day respect the same rules as the optimizer? (exported for tests) */
export { classifyDay };
export { toDay, formatDay };
