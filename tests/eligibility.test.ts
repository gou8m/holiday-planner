import { describe, expect, it } from "vitest";
import { toDay } from "@/lib/dates";
import { CLIENT_CAL, COMPANY_CAL, WORK_CAL, hol, model } from "./helpers";
import { yearStats } from "@/lib/engine/stats";

// Fixture holidays (test data only): India/Telangana work calendar + UK client calendar.
const fixtures = () => [
  hol(WORK_CAL, "2027-01-26", "Republic Day"),
  hol(WORK_CAL, "2027-10-08", "Telangana state festival", { category: "state", regions: ["IN-TG"] }),
  hol(CLIENT_CAL, "2027-05-03", "Early May bank holiday", { category: "bank" }),
  hol(CLIENT_CAL, "2027-12-27", "Christmas Day (substitute day)", { category: "bank" }),
];
const eligibleDates = (m: ReturnType<typeof model>) => m.evaluated.filter((e) => e.eligible).map((e) => e.effectiveDate).sort();

describe("holiday policy eligibility (Scenarios A–D, G)", () => {
  it("A: working-location policy ignores UK holidays", () => {
    const m = model({ holidays: fixtures(), policy: { type: "work" } });
    expect(eligibleDates(m)).toEqual(["2027-01-26", "2027-10-08"]);
    expect(m.info(toDay("2027-05-03")).fullHoliday).toBe(false);
    expect(m.info(toDay("2027-05-03")).ineligible.length).toBe(1);
  });
  it("B: client policy counts only UK holidays", () => {
    const m = model({ holidays: fixtures(), policy: { type: "client" } });
    expect(eligibleDates(m)).toEqual(["2027-05-03", "2027-12-27"]);
  });
  it("C: both = union, duplicate dates counted once", () => {
    const h = [...fixtures(), hol(CLIENT_CAL, "2027-01-26", "Some UK event on the same date")];
    const m = model({ holidays: h, policy: { type: "both" } });
    expect(eligibleDates(m).length).toBe(5); // 5 records…
    expect(yearStats(m, 2027).eligibleHolidayDates).toBe(4); // …but 4 distinct days off
  });
  it("C2: 'both' in selected-only mode grants nothing until holidays are individually chosen", () => {
    const f = fixtures();
    const m0 = model({ holidays: f, policy: { type: "both", bothMode: "selected" } });
    expect(eligibleDates(m0)).toEqual([]);
    const m1 = model({ holidays: f, policy: { type: "both", bothMode: "selected", overrides: { [f[2].id]: { eligible: true } } } });
    expect(eligibleDates(m1)).toEqual(["2027-05-03"]);
  });
  it("D: custom policy grants only enabled calendars, and per-holiday overrides win", () => {
    const f = fixtures();
    const m = model({
      holidays: f,
      policy: { type: "custom", enabledCalendarIds: [CLIENT_CAL.id], overrides: { [f[3].id]: { eligible: false }, [f[0].id]: { eligible: true } } },
    });
    expect(eligibleDates(m)).toEqual(["2027-01-26", "2027-05-03"]);
  });
  it("G: same date in two calendars counts as one holiday", () => {
    const h = [hol(WORK_CAL, "2027-01-01", "New Year's Day"), hol(CLIENT_CAL, "2027-01-01", "New Year's Day")];
    const m = model({ holidays: h, policy: { type: "both" } });
    const info = m.info(toDay("2027-01-01"));
    expect(info.eligible.length).toBe(2);
    expect(yearStats(m, 2027).eligibleHolidayDates).toBe(1);
  });
  it("same holiday with different names on the same date is one day off", () => {
    const h = [hol(WORK_CAL, "2027-12-25", "Christmas"), hol(CLIENT_CAL, "2027-12-25", "Christmas Day")];
    expect(yearStats(model({ holidays: h, policy: { type: "both" } }), 2027).eligibleHolidayDates).toBe(1);
  });
  it("observances are never a day off unless the user opts in", () => {
    const f = [hol(WORK_CAL, "2027-04-14", "Ambedkar Jayanti", { category: "observance", mandatory: false })];
    expect(eligibleDates(model({ holidays: f }))).toEqual([]);
    expect(eligibleDates(model({ holidays: f, policy: { overrides: { [f[0].id]: { eligible: true } } } }))).toEqual(["2027-04-14"]);
  });
  it("optional holidays need the includeOptional switch", () => {
    const f = [hol(WORK_CAL, "2027-03-22", "Optional festival", { category: "optional", mandatory: false })];
    expect(eligibleDates(model({ holidays: f }))).toEqual([]);
    expect(eligibleDates(model({ holidays: f, policy: { includeOptional: true } }))).toEqual(["2027-03-22"]);
  });
  it("company calendar holidays apply under every non-custom policy; 'company' policy excludes others", () => {
    const f = [hol(COMPANY_CAL, "2027-06-01", "Founders day", { category: "company" }), ...fixtures()];
    const cal = [WORK_CAL, CLIENT_CAL, COMPANY_CAL];
    expect(eligibleDates(model({ holidays: f, calendars: cal, policy: { type: "client" } }))).toContain("2027-06-01");
    expect(eligibleDates(model({ holidays: f, calendars: cal, policy: { type: "company" } }))).toEqual(["2027-06-01"]);
  });
  it("uses the observed date and keeps the original date separate", () => {
    const f = [hol(CLIENT_CAL, "2027-12-25", "Christmas Day", { observedDate: "2027-12-27", category: "bank" })];
    const m = model({ holidays: f, policy: { type: "client" } });
    expect(m.info(toDay("2027-12-25")).fullHoliday).toBe(false);
    expect(m.info(toDay("2027-12-27")).fullHoliday).toBe(true);
    expect(f[0].date).toBe("2027-12-25");
  });
  it("a manual observed-date correction overrides the provider", () => {
    const f = [hol(WORK_CAL, "2027-07-04", "Independence Day")];
    const m = model({ holidays: f, policy: { overrides: { [f[0].id]: { observedDate: "2027-07-05" } } } });
    expect(m.info(toDay("2027-07-05")).fullHoliday).toBe(true);
    expect(m.info(toDay("2027-07-04")).fullHoliday).toBe(false);
  });
});
