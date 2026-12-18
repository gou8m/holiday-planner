import type { Engine } from "../useEngine";
import type { LeaveEntry } from "../types";
import { formatISO, toDay } from "../dates";
import { previewCharge } from "../engine/balance";

/** Generate the annual leave plan as a PDF (client-side, no server round-trip). */
export async function buildPlanPDF(engine: Engine, leave: LeaveEntry[], who: string): Promise<Blob> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  let y = 56;
  const line = (text: string, size = 10, bold = false, gap = 16) => {
    if (y > 780) { doc.addPage(); y = 56; }
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(size);
    doc.text(text, 48, y);
    y += gap;
  };
  const b = engine.balance;
  line(`Annual leave plan ${engine.year}`, 20, true, 28);
  if (who) line(who, 10, false, 20);
  line(`Entitlement ${b.entitled}  ·  Carried forward ${b.carriedForward}  ·  Used before tracking ${b.openingUsed}`, 10);
  line(`Approved ${b.usedApproved}  ·  Pending ${b.usedPending}  ·  Planned ${b.usedPlanned}  ·  Remaining ${b.remaining}`, 10, true, 26);
  line("Leave entries", 13, true, 20);
  const sorted = [...leave].sort((a, c) => a.start.localeCompare(c.start));
  if (!sorted.length) line("No leave planned.", 10);
  for (const l of sorted) {
    const cost = [...previewCharge(engine.model, toDay(l.start), toDay(l.end)).values()].reduce((s, v) => s + v, 0);
    void cost;
    const days = engine.model.leaveDayNums().filter((d) => d >= toDay(l.start) && d <= toDay(l.end)).reduce((s, d) => s + engine.model.info(d).chargeIfLeave, 0);
    line(`${formatISO(l.start, { weekday: true, year: true })} – ${formatISO(l.end, { weekday: true, year: true })}   [${l.status}]  ${l.type}  ${days} day(s) charged${l.notes ? "  – " + l.notes : ""}`, 10);
  }
  y += 10;
  line(`Eligible holidays ${engine.year}`, 13, true, 20);
  const hs = engine.model.evaluated.filter((e) => e.eligible && e.effectiveDate.startsWith(String(engine.year))).sort((a, c) => a.effectiveDate.localeCompare(c.effectiveDate));
  for (const h of hs) line(`${formatISO(h.effectiveDate, { weekday: true })}   ${h.name}   (${h.holiday.country})`, 10, false, 14);
  return doc.output("blob");
}
