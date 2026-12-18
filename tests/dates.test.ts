import { describe, expect, it } from "vitest";
import { daysInYear, fromDay, inclusiveToHalfOpen, isLeapYear, monthStart, toDay, todayISO, weekdayOf, yearEndExclusive, yearStart } from "@/lib/dates";

describe("date primitives", () => {
  it("round-trips ISO dates", () => {
    for (const iso of ["1970-01-01", "2024-02-29", "2027-12-31", "2100-03-01"]) expect(fromDay(toDay(iso))).toBe(iso);
  });
  it("computes weekdays (0 = Sunday)", () => {
    expect(weekdayOf(toDay("2027-01-01"))).toBe(5); // Friday
    expect(weekdayOf(toDay("2024-02-29"))).toBe(4); // Thursday
    expect(weekdayOf(toDay("1970-01-01"))).toBe(4);
  });
  it("handles leap years", () => {
    expect(isLeapYear(2024)).toBe(true);
    expect(isLeapYear(2100)).toBe(false);
    expect(isLeapYear(2000)).toBe(true);
    expect(daysInYear(2024)).toBe(366);
    expect(yearEndExclusive(2024) - yearStart(2024)).toBe(366);
    expect(monthStart(2024, 2) - monthStart(2024, 1)).toBe(29);
  });
  it("half-open conversion has no off-by-one", () => {
    const [a, b] = inclusiveToHalfOpen("2027-12-30", "2028-01-02");
    expect(b - a).toBe(4);
  });
  it("rejects invalid dates", () => {
    expect(() => toDay("2027-02-30x")).toThrow();
  });
  it("todayISO is date-only and zone aware", () => {
    const instant = new Date("2027-01-01T23:30:00Z");
    expect(todayISO("Asia/Kolkata", instant)).toBe("2027-01-02");
    expect(todayISO("America/Los_Angeles", instant)).toBe("2027-01-01");
  });
});
