import { NextResponse, type NextRequest } from "next/server";
import { ZodError } from "zod";
import { toCsv } from "@/lib/csv";
import { isRestaurantAdmin, isTenantContext } from "@/server/auth/permissions";
import { getAuthContext } from "@/server/auth/session";
import { NotFoundError } from "@/server/errors";
import { isReportTable, reportTableRows } from "@/server/reports/export";
import { getReport } from "@/server/services/reports";

/**
 * Rapor tablosunu CSV olarak indirir. Yalnızca restoran yöneticisi.
 *   ?rapor=ozet|ciro|odeme|urunler|garsonlar|saatlik|istisnalar&bas=YYYY-AA-GG&bit=YYYY-AA-GG&sube=<id>
 */
export async function GET(request: NextRequest) {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: "Oturum açın" }, { status: 401 });
  if (!isTenantContext(ctx) || !isRestaurantAdmin(ctx)) {
    return NextResponse.json({ error: "Yetkiniz yok" }, { status: 403 });
  }

  const q = request.nextUrl.searchParams;
  const table = q.get("rapor");
  if (!isReportTable(table)) return NextResponse.json({ error: "Geçersiz rapor" }, { status: 400 });

  let report;
  try {
    report = await getReport(ctx, { from: q.get("bas") ?? "", to: q.get("bit") ?? "", branchId: q.get("sube") });
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json({ error: error.issues[0]?.message ?? "Geçersiz filtre" }, { status: 400 });
    }
    if (error instanceof NotFoundError) return NextResponse.json({ error: error.message }, { status: 404 });
    throw error;
  }

  const range = report.filter.from === report.filter.to ? report.filter.from : `${report.filter.from}_${report.filter.to}`;
  const filename = `menuce-${table}-${range}.csv`;
  return new NextResponse(toCsv(reportTableRows(report, table)), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
