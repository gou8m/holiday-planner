import { describe, expect, it } from "vitest";
import { toDay } from "@/lib/dates";
import { findBreaks } from "@/lib/engine/breaks";
import { optimize } from "@/lib/engine/optimizer";
import { WORK_CAL, hol, leave, model, prefs } from "./helpers";

describe("work schedule & breaks (Scenarios E, F, H)", () => {
  it("E: Friday holiday + weekend = 3 days off for 0 leave", () => {
    const m = model({ holidays: [hol(WORK_CAL, "2027-01-01", "New Year's Day")], policy: { type: "work" } }); // Fri
    const b = findBreaks(m, toDay("2027-01-01") - 10, toDay("2027-01-01") + 10, 3);
    expect(b).toHaveLength(1);
    expect(b[0].length).toBe(3);
    expect(b[0].leaveCost).toBe(0);
    expect(b[0].holidayDays).toBe(1);
    expect(b[0].weekendDays).toBe(2);
  });

  it("F: Monday holiday, leave Friday => 4 days off for 1 leave day", () => {
    const m = model({ holidays: [hol(WORK_CAL, "2027-05-03", "Early May bank holiday")] }); // Mon
    const r = optimize({ model: m, year: 2027, budget: 5, prefs: prefs() });
    const c = r.clusters.flatMap((x) => [x.head, ...x.alternatives]).find((x) => x.key === "2027-04-30_2027-04-30");
    expect(c).toBeTruthy();
    expect(c!.totalDays).toBe(4);
    expect(c!.cost).toBe(1);
    expect(c!.efficiency).toBe(4);
    expect(c!.holidayDays).toBe(1);
    expect(c!.weekendDays).toBe(2);
    expect(c!.leaveDates).toEqual(["2027-04-30"]);
  });

  it("H: working Saturdays – Saturday is not a weekend", () => {
    const m = model({
      holidays: [hol(WORK_CAL, "2027-01-01", "New Year's Day")],
      schedule: { workingDays: [false, true, true, true, true, true, true] },
    });
    expect(m.info(toDay("2027-01-02")).scheduledWorking).toBe(true);
    expect(m.info(toDay("2027-01-02")).isOff).toBe(false);
    expect(m.info(toDay("2027-01-03")).isOff).toBe(true);
    const b = findBreaks(m, toDay("2026-12-20"), toDay("2027-01-20"), 1);
    // Friday holiday is only a 1-day break because Saturday is a working day
    expect(b.find((x) => x.start <= toDay("2027-01-01") && x.end > toDay("2027-01-01"))?.length).toBe(1);
  });

  it("different weekly schedule (Fri–Sat weekend)", () => {
    const m = model({ schedule: { workingDays: [true, true, true, true, true, false, false] } });
    expect(m.info(toDay("2027-01-01")).isOff).toBe(true); // Friday off
    expect(m.info(toDay("2027-01-03")).isOff).toBe(false); // Sunday works
  });

  it("existing leave merges into a break", () => {
    const m = model({ holidays: [hol(WORK_CAL, "2027-05-03", "Early May")], leave: [leave("2027-04-30", "2027-04-30")] });
    const b = findBreaks(m, toDay("2027-04-20"), toDay("2027-05-10"), 2).find((x) => x.start <= toDay("2027-05-03") && x.end > toDay("2027-05-03"))!;
    expect(b.length).toBe(4);
    expect(b.leaveCost).toBe(1);
  });

  it("company shutdown periods are free days off", () => {
    const m = model({ shutdowns: [{ id: "s", name: "Winter shutdown", start: "2027-12-27", end: "2027-12-31" }] });
    const b = findBreaks(m, toDay("2027-12-20"), toDay("2028-01-10"), 5);
    expect(b[0].shutdownDays).toBe(5);
    expect(b[0].length).toBe(9); // Sat 25 → Sun 2 Jan
    expect(b[0].leaveCost).toBe(0);
  });

  it("half-day holiday is a working day costing 0.5 leave", () => {
    const m = model({ holidays: [hol(WORK_CAL, "2027-12-24", "Christmas Eve (half day)", { halfDay: true })] });
    const i = m.info(toDay("2027-12-24"));
    expect(i.halfHoliday).toBe(true);
    expect(i.isOff).toBe(false);
    expect(i.chargeIfLeave).toBe(0.5);
  });

  it("holiday on a weekend does not create an extra weekday off", () => {
    const m = model({ holidays: [hol(WORK_CAL, "2027-01-02", "Saturday holiday")] }); // Sat
    const b = findBreaks(m, toDay("2026-12-28"), toDay("2027-01-10"), 2);
    expect(b[0].length).toBe(2);
  });
});
