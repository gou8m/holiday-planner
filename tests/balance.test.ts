import { describe, expect, it } from "vitest";
import { toDay } from "@/lib/dates";
import { computeBalance, previewCharge, sanitizeEntitlement } from "@/lib/engine/balance";
import { WORK_CAL, hol, leave, model } from "./helpers";

const ent = { entitled: 20, carriedForward: 0, openingUsed: 0, optionalDays: 2 };

describe("leave balance engine", () => {
  it("I: approved leave over a public holiday does not deduct for the holiday", () => {
    const m = model({
      holidays: [hol(WORK_CAL, "2027-03-17", "Midweek holiday")], // Wednesday
      leave: [leave("2027-03-15", "2027-03-19")], // Mon–Fri
    });
    const b = computeBalance(m, 2027, ent);
    expect(b.usedApproved).toBe(4);
    expect(b.remaining).toBe(16);
    expect(b.freeDaysInLeave).toBe(1);
  });

  it("I2: charges the holiday only if policy explicitly says holidays consume leave", () => {
    const m = model({
      holidays: [hol(WORK_CAL, "2027-03-17", "Midweek holiday")],
      leave: [leave("2027-03-15", "2027-03-19")],
      policy: { holidaysConsumeLeave: true },
    });
    expect(computeBalance(m, 2027, ent).usedApproved).toBe(5);
  });

  it("weekends are free unless the policy says calendar days count", () => {
    const l = [leave("2027-03-15", "2027-03-21")]; // Mon–Sun
    expect(computeBalance(model({ leave: l }), 2027, ent).usedApproved).toBe(5);
    expect(computeBalance(model({ leave: l, policy: { weekendsConsumeLeave: true } }), 2027, ent).usedApproved).toBe(7);
  });

  it("K: leave spanning December and January debits each year separately", () => {
    const m = model({
      holidays: [hol(WORK_CAL, "2027-01-01", "New Year's Day")],
      leave: [leave("2026-12-28", "2027-01-06")],
    });
    const b26 = computeBalance(m, 2026, { ...ent, entitled: 20 });
    const b27 = computeBalance(m, 2027, { ...ent, entitled: 20 });
    expect(b26.usedApproved).toBe(4); // 28,29,30,31 Dec
    expect(b27.usedApproved).toBe(3); // 4,5,6 Jan (1 Jan is a holiday, 2-3 weekend)
    expect(b26.remaining).toBe(16);
    expect(b27.remaining).toBe(17);
  });

  it("duplicate / overlapping entries are not double counted", () => {
    const m = model({ leave: [leave("2027-03-15", "2027-03-17"), leave("2027-03-15", "2027-03-17"), leave("2027-03-16", "2027-03-18", { status: "pending" })] });
    const b = computeBalance(m, 2027, ent);
    expect(b.usedApproved + b.usedPending + b.usedPlanned).toBe(4); // 15–18
  });

  it("splits used days by status", () => {
    const m = model({
      leave: [
        leave("2027-03-15", "2027-03-15", { status: "approved" }),
        leave("2027-04-12", "2027-04-13", { status: "pending" }),
        leave("2027-05-10", "2027-05-12", { status: "planned" }),
      ],
    });
    const b = computeBalance(m, 2027, ent);
    expect([b.usedApproved, b.usedPending, b.usedPlanned]).toEqual([1, 2, 3]);
    expect(b.usedTracked).toBe(6);
  });

  it("non-annual leave types do not touch the annual balance", () => {
    const m = model({ leave: [leave("2027-03-15", "2027-03-16", { type: "sick" }), leave("2027-03-17", "2027-03-17", { type: "optional" })] });
    const b = computeBalance(m, 2027, ent);
    expect(b.usedTracked).toBe(0);
    expect(b.otherLeaveDays).toBe(2);
    expect(b.optional.used).toBe(1);
    expect(b.optional.remaining).toBe(1);
  });

  it("includes carried-forward and opening used; flags overdrawn balances", () => {
    const m = model({ leave: [leave("2027-03-15", "2027-03-19")] });
    const b = computeBalance(m, 2027, { entitled: 5, carriedForward: 2, openingUsed: 4, optionalDays: 0 });
    expect(b.pool).toBe(7);
    expect(b.remaining).toBe(7 - 4 - 5);
    expect(b.overdrawn).toBe(true);
  });

  it("sanitises negative / NaN inputs", () => {
    expect(sanitizeEntitlement({ entitled: -5, carriedForward: NaN, openingUsed: -1, optionalDays: Infinity })).toEqual({
      entitled: 0, carriedForward: 0, openingUsed: 0, optionalDays: 0,
    });
  });

  it("previewCharge ignores days already covered and splits by year", () => {
    const m = model({ leave: [leave("2026-12-29", "2026-12-29")] });
    const p = previewCharge(m, toDay("2026-12-28"), toDay("2027-01-05"));
    expect(p.get(2026)).toBe(3); // 28, 30, 31 (29 is already booked)
  });
});
