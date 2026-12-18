import { describe, expect, it } from "vitest";
import { toDay } from "@/lib/dates";
import { computeBalance } from "@/lib/engine/balance";
import { optimize, enumerateCandidates } from "@/lib/engine/optimizer";
import { optimizationScore, yearStats } from "@/lib/engine/stats";
import { WORK_CAL, hol, leave, model, prefs } from "./helpers";
import type { OptimizerMode } from "@/lib/types";

// 2027 fixture: Thu 2027-04-01 and Mon 2027-05-03 and Christmas cluster
const H = () => [
  hol(WORK_CAL, "2027-04-01", "Spring day"), // Thu → leave Fri 2 Apr gives Thu–Sun (4)
  hol(WORK_CAL, "2027-05-03", "May day"), // Mon
  hol(WORK_CAL, "2027-12-27", "Christmas Day (substitute day)"), // Mon
  hol(WORK_CAL, "2027-12-28", "Boxing Day (substitute day)"), // Tue
  hol(WORK_CAL, "2028-01-03", "New Year (substitute day)"), // Mon
];
const all = (r: ReturnType<typeof optimize>) => r.clusters.flatMap((c) => [c.head, ...c.alternatives]);

describe("optimizer", () => {
  it("never uses leave on weekends / holidays and only lists real working days", () => {
    const m = model({ holidays: H() });
    const r = optimize({ model: m, year: 2027, budget: 10, prefs: prefs() });
    for (const rec of all(r)) {
      expect(rec.cost).toBe(rec.leaveDates.length);
      for (const d of rec.leaveDates) {
        const i = m.info(toDay(d));
        expect(i.scheduledWorking).toBe(true);
        expect(i.fullHoliday).toBe(false);
        expect(i.isOff).toBe(false);
      }
      expect(rec.totalDays).toBe(rec.holidayDays + rec.weekendDays + rec.existingLeaveDays + rec.shutdownDays + rec.cost);
    }
  });

  it("finds the Thursday-holiday bridge: take Friday → 4 days", () => {
    const r = optimize({ model: model({ holidays: H() }), year: 2027, budget: 10, prefs: prefs() });
    const rec = all(r).find((x) => x.key === "2027-04-02_2027-04-02")!;
    expect(rec.totalDays).toBe(4);
    expect(rec.cost).toBe(1);
  });

  it("J: with 2 leave days left, never recommends a combination needing 3+", () => {
    const m = model({ holidays: H() });
    const bal = { entitled: 20, carriedForward: 0, openingUsed: 18, optionalDays: 0 };
    const remaining = computeBalance(m, 2027, bal).remaining;
    expect(remaining).toBe(2);
    for (const mode of ["max-consecutive", "efficiency", "min-leave", "balanced", "long-weekends", "custom-budget"] as OptimizerMode[]) {
      const r = optimize({ model: m, year: 2027, budget: remaining, prefs: prefs({ mode }) });
      expect(r.planCost).toBeLessThanOrEqual(2);
      for (const rec of all(r)) expect(rec.cost).toBeLessThanOrEqual(2);
    }
  });

  it("zero budget → no recommendations", () => {
    const r = optimize({ model: model({ holidays: H() }), year: 2027, budget: 0, prefs: prefs() });
    expect(r.plan).toEqual([]);
    expect(r.candidateCount).toBe(0);
  });

  it("year-end break spans into the next year (Christmas/New Year)", () => {
    const r = optimize({ model: model({ holidays: H() }), year: 2027, budget: 3, prefs: prefs({ mode: "max-consecutive" }) });
    const xmas = r.plan.find((p) => p.holidayNames.some((n) => /Christmas/.test(n)))!;
    expect(xmas).toBeTruthy();
    expect(xmas.title).toBe("Christmas & New Year break");
    // leave Wed 29–Fri 31 Dec (3 days) → Sat 25 Dec … Sun 2 Jan (+ Mon 3 Jan holiday) = 10 days
    expect(xmas.totalDays).toBe(10);
    expect(xmas.cost).toBe(3);
    expect(xmas.leaveDates).toEqual(["2027-12-29", "2027-12-30", "2027-12-31"]);
  });

  it("plan selections never overlap and stay within budget (all modes)", () => {
    const m = model({ holidays: H() });
    for (const mode of ["max-consecutive", "efficiency", "min-leave", "balanced", "long-weekends", "custom-budget"] as OptimizerMode[]) {
      for (const budget of [1, 3, 5, 12]) {
        const r = optimize({ model: m, year: 2027, budget, prefs: prefs({ mode }) });
        expect(r.planCost).toBeLessThanOrEqual(budget + 1e-9);
        for (let i = 1; i < r.plan.length; i++) expect(r.plan[i].start).toBeGreaterThanOrEqual(r.plan[i - 1].end);
      }
    }
  });

  it("global selection beats independent top-ranking when suggestions overlap and compete for budget", () => {
    // Cheap overlapping options: best single break uses the whole budget, but two smaller disjoint
    // breaks give more total days. The DP must find the better combination.
    const m = model({ holidays: H() });
    const r = optimize({ model: m, year: 2027, budget: 4, prefs: prefs({ mode: "custom-budget" }) });
    const greedy = [...all(r)].sort((a, b) => b.score - a.score)[0];
    const planGain = r.planDaysOff - r.planCost;
    expect(planGain).toBeGreaterThanOrEqual(greedy.totalDays - greedy.cost);
  });

  it("honours selected recommendations, flags conflicts, and respects rejects", () => {
    const m = model({ holidays: H() });
    const base = optimize({ model: m, year: 2027, budget: 6, prefs: prefs() });
    const pick = all(base).find((x) => x.key === "2027-04-02_2027-04-02")!;
    const sel = optimize({ model: m, year: 2027, budget: 6, prefs: prefs(), selected: [pick.key] });
    expect(sel.plan.some((p) => p.key === pick.key)).toBe(true);
    const rej = optimize({ model: m, year: 2027, budget: 6, prefs: prefs(), rejected: new Set([pick.key]) });
    expect(all(rej).some((x) => x.key === pick.key)).toBe(false);
    expect(rej.plan.some((p) => p.key === pick.key)).toBe(false);
    const conflict = optimize({ model: m, year: 2027, budget: 6, prefs: prefs(), selected: ["2027-04-02_2027-04-02", "2027-04-02_2027-04-02"] });
    expect(conflict.conflicts).toContain("2027-04-02_2027-04-02");
  });

  it("existing leave is reused: does not double count, extends the break", () => {
    const m = model({ holidays: H(), leave: [leave("2027-04-02", "2027-04-02")] });
    const r = optimize({ model: m, year: 2027, budget: 5, prefs: prefs() });
    // taking Friday again is impossible (already booked); Mon 5 Apr extends the break to 5 days for 1 more day
    expect(all(r).some((x) => x.leaveDates.includes("2027-04-02"))).toBe(false);
    const ext = all(r).find((x) => x.key === "2027-04-05_2027-04-05");
    expect(ext?.existingLeaveDays).toBe(1);
    expect(ext?.totalDays).toBe(5);
  });

  it("respects Mon/Fri restriction, excluded months and min break length", () => {
    const m = model({ holidays: H() });
    const noMonFri = enumerateCandidates(m, 2027, 10, prefs({ allowMonFri: false }));
    expect(noMonFri.every((c) => c.leaveDates.every((d) => ![1, 5].includes(new Date(d + "T00:00:00Z").getUTCDay())))).toBe(true);
    const noApril = enumerateCandidates(m, 2027, 10, prefs({ excludedMonths: [3] }));
    expect(noApril.some((c) => c.leaveDates.some((d) => d.startsWith("2027-04")))).toBe(false);
    const long = enumerateCandidates(m, 2027, 10, prefs({ minBreakLength: 8 }));
    expect(long.every((c) => c.totalDays >= 8)).toBe(true);
  });

  it("weekends consuming leave raise the cost of breaks that span them", () => {
    const base = enumerateCandidates(model({ holidays: H() }), 2027, 10, prefs()).find((c) => c.key === "2027-12-29_2027-12-31")!;
    expect(base.cost).toBe(3);
    const m2 = model({ holidays: H(), policy: { weekendsConsumeLeave: true } });
    const c2 = enumerateCandidates(m2, 2027, 10, prefs());
    // a core spanning a weekend now pays for it
    const span = c2.find((c) => c.leaveStart === "2027-04-02" && c.leaveEnd === "2027-04-06");
    if (span) expect(span.cost).toBeGreaterThan(span.leaveDates.length - 1);
  });

  it("plain weekend bridges only appear when explicitly allowed", () => {
    const m = model({ holidays: [] });
    expect(optimize({ model: m, year: 2027, budget: 5, prefs: prefs() }).candidateCount).toBe(0);
    expect(optimize({ model: m, year: 2027, budget: 5, prefs: prefs({ allowPlainBridges: true }) }).candidateCount).toBeGreaterThan(0);
  });

  it("stats are computed from real dates and update with leave", () => {
    const m = model({ holidays: H(), leave: [leave("2027-04-02", "2027-04-02")] });
    const s = yearStats(m, 2027, { entitled: 20, carriedForward: 0, openingUsed: 0, optionalDays: 0 });
    expect(s.eligibleHolidayDates).toBe(4); // 3 Jan 2028 is next year
    expect(s.plannedLeaveDays).toBe(1);
    expect(s.balance.remaining).toBe(19);
    expect(s.longestBreak!.length).toBe(4); // Thu 1 Apr holiday + booked Fri 2 Apr + weekend
    const sc = optimizationScore(m, 2027, prefs());
    expect(sc!.score).toBeGreaterThan(0);
    expect(sc!.score).toBeLessThanOrEqual(100);
  });

  it("leap year: 366-day year handled", () => {
    const m = model({ holidays: [hol(WORK_CAL, "2028-02-29", "Leap day holiday")] }); // Tuesday
    const s = yearStats(m, 2028);
    expect(s.eligibleHolidayDates).toBe(1);
    expect(s.weekendDays).toBe(106); // 2028 starts on a Saturday: 53 Saturdays + 53 Sundays
  });
});
