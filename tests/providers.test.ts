import { describe, expect, it } from "vitest";
import { parseICS, buildICS } from "@/lib/io/ics";
import { assess, fetchHolidays } from "@/lib/providers/registry";
import { collectIssues, resultKey } from "@/lib/holidays/issues";
import { bindHolidays, buildCalendars, appliesToRegion } from "@/lib/holidays/bind";
import type { FetchLike } from "@/lib/providers/types";
import type { ProviderResult } from "@/lib/types";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

describe("holiday providers & data-quality", () => {
  it("L: provider outage is reported as failed with a warning – never silently empty", async () => {
    const down: FetchLike = async () => {
      throw new Error("network down");
    };
    const r = await fetchHolidays("DE", 2027, down);
    expect(r.status).toBe("failed");
    expect(r.warnings.join(" ")).toMatch(/network down/);
    const cals = buildCalendars([{ country: "IN", region: "IN-TG" }], [{ country: "DE", primary: true }]);
    const issues = collectIssues(cals, { [resultKey("DE", 2027)]: r }, [2027]);
    const deIssue = issues.find((i) => i.country === "DE")!;
    expect(deIssue.severity).toBe("error");
    expect(deIssue.message).toMatch(/Could not load holidays/);
    // not loaded at all → also flagged
    expect(issues.find((i) => i.country === "IN")?.message).toMatch(/not loaded/);
  });

  it("L2: incomplete provider data is downgraded to partial with a warning", () => {
    const r: ProviderResult = {
      country: "FR", year: 2027, provider: "x", status: "ok", warnings: [], fetchedAt: "",
      holidays: [{ key: "a", name: "A", date: "2027-01-01", country: "FR", regions: null, category: "national", mandatory: true, verification: "confirmed", sourceType: "provider", source: "s" }],
    };
    const a = assess(r);
    expect(a.status).toBe("partial");
    const issues = collectIssues(buildCalendars([], [{ country: "FR", primary: true }]), { [resultKey("FR", 2027)]: a }, [2027]);
    expect(issues[0].severity).toBe("warning");
  });

  it("falls through providers and reports empty (awaiting announcement) when nobody has data", async () => {
    const none: FetchLike = async (url) => (url.includes("nager") ? new Response(null, { status: 204 }) : new Response("BEGIN:VCALENDAR\nEND:VCALENDAR", { status: 200 }));
    const r = await fetchHolidays("DE", 2099, none);
    expect(r.status).toBe("empty");
  });

  it("falls back to the next provider when the first fails", async () => {
    const f: FetchLike = async (url) => {
      if (url.includes("gov.uk")) return new Response("boom", { status: 500 });
      if (url.includes("nager"))
        return json([
          { date: "2027-01-01", localName: "New Year's Day", name: "New Year's Day", countryCode: "GB", global: true, counties: null, types: ["Public"] },
          { date: "2027-04-02", localName: "Good Friday", name: "Good Friday", countryCode: "GB", global: true, counties: null, types: ["Public"] },
          { date: "2027-05-03", localName: "May", name: "Early May bank holiday", countryCode: "GB", global: true, counties: null, types: ["Public"] },
        ]);
      return new Response("", { status: 500 });
    };
    const r = await fetchHolidays("GB", 2027, f);
    expect(r.provider).toBe("nager");
    expect(r.holidays).toHaveLength(3);
    expect(r.warnings.join(" ")).toMatch(/GOV\.UK/);
  });

  it("GOV.UK: merges divisions, marks regional holidays and keeps the official source", async () => {
    const doc = {
      "england-and-wales": { events: [{ title: "New Year's Day", date: "2027-01-01" }, { title: "Good Friday", date: "2027-03-26" }, { title: "Easter Monday", date: "2027-03-29" }, { title: "Early May bank holiday", date: "2027-05-03" }] },
      scotland: { events: [{ title: "New Year's Day", date: "2027-01-01" }, { title: "2nd January", date: "2027-01-04" }, { title: "Good Friday", date: "2027-03-26" }] },
      "northern-ireland": { events: [{ title: "New Year's Day", date: "2027-01-01" }, { title: "St Patrick's Day", date: "2027-03-17" }, { title: "Good Friday", date: "2027-03-26" }] },
    };
    const r = await fetchHolidays("GB", 2027, async () => json(doc));
    const ny = r.holidays.find((h) => h.name === "New Year's Day")!;
    expect(ny.regions).toBeNull();
    expect(ny.sourceType).toBe("official");
    expect(r.holidays.find((h) => h.name === "Easter Monday")!.regions).toEqual(["GB-ENG", "GB-WLS"]);
    expect(r.holidays.find((h) => h.name === "St Patrick's Day")!.regions).toEqual(["GB-NIR"]);
    // binding by region
    const eng = buildCalendars([], [{ country: "GB", region: "GB-ENG", primary: true }])[0];
    const names = bindHolidays(eng, [r]).map((h) => h.name);
    expect(names).toContain("Easter Monday");
    expect(names).not.toContain("St Patrick's Day");
    expect(names).not.toContain("2nd January");
  });

  it("regional holidays are not assumed when the user has no region", () => {
    expect(appliesToRegion({ regions: ["US-CA"] } as never, undefined)).toBe(false);
    expect(appliesToRegion({ regions: null } as never, undefined)).toBe(true);
  });

  it("ICS feed: public holidays vs observances, tentative dates flagged as estimated", async () => {
    const ics = [
      "BEGIN:VCALENDAR",
      "BEGIN:VEVENT", "DTSTART;VALUE=DATE:20270126", "DTEND;VALUE=DATE:20270127", "DESCRIPTION:Public holiday", "SUMMARY:Republic Day", "END:VEVENT",
      "BEGIN:VEVENT", "DTSTART;VALUE=DATE:20270407", "DTEND;VALUE=DATE:20270408", "DESCRIPTION:Observance\\nTo hide", "SUMMARY:Ugadi", "END:VEVENT",
      "BEGIN:VEVENT", "DTSTART;VALUE=DATE:20270310", "DTEND;VALUE=DATE:20270311", "DESCRIPTION:Public holiday\\nDate is tentative and may change.", "SUMMARY:Eid", "END:VEVENT",
      "BEGIN:VEVENT", "DTSTART;VALUE=DATE:20270101", "DTEND;VALUE=DATE:20270102", "DESCRIPTION:Public holiday", "SUMMARY:New Year", "END:VEVENT",
      "BEGIN:VEVENT", "DTSTART;VALUE=DATE:20270801", "DTEND;VALUE=DATE:20270802", "DESCRIPTION:Public holiday", "SUMMARY:Aug", "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");
    const r = await fetchHolidays("IN", 2027, async () => new Response(ics));
    const by = (n: string) => r.holidays.find((h) => h.name === n)!;
    expect(by("Republic Day").category).toBe("national");
    expect(by("Ugadi").category).toBe("observance");
    expect(by("Eid").verification).toBe("estimated");
    expect(r.holidays.every((h) => h.date.startsWith("2027"))).toBe(true);
  });

  it("ICS import/export round-trips date-only events without shifting days", () => {
    const text = buildICS([{ uid: "1", start: "2027-12-30", end: "2028-01-02", summary: "Winter, break; trip" }]);
    expect(text).toContain("DTSTART;VALUE=DATE:20271230");
    expect(text).toContain("DTEND;VALUE=DATE:20280103");
    const ev = parseICS(text)[0];
    expect(ev.start).toBe("2027-12-30");
    expect(ev.end).toBe("2028-01-02");
    expect(ev.summary).toBe("Winter, break; trip");
  });
});
