import { NextResponse, type NextRequest } from "next/server";
import { fetchHolidays } from "@/lib/providers/registry";

export async function GET(req: NextRequest) {
  const country = (req.nextUrl.searchParams.get("country") ?? "").toUpperCase();
  const year = Number(req.nextUrl.searchParams.get("year"));
  if (!/^[A-Z]{2}$/.test(country) || !Number.isInteger(year) || year < 2000 || year > 2100) {
    return NextResponse.json({ error: "country (ISO-2) and year (2000-2100) are required" }, { status: 400 });
  }
  const result = await fetchHolidays(country, year);
  return NextResponse.json(result, {
    headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" },
  });
}
