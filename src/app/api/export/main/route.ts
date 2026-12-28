import { NextRequest, NextResponse } from "next/server";
import { getConfig } from "@/lib/config";
import { getMainTable } from "@/lib/data-service";
import { buildExcelBuffer } from "@/lib/excel-service";
import { normalizeTimeframe, parseMultiParam } from "@/lib/filters";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function timestampSlug(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}_` +
    `${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}`
  );
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const search = searchParams.get("q") || "";
    const filters = {
      district: searchParams.get("district") || "",
      upazila: searchParams.get("upazila") || "",
      timeframe: normalizeTimeframe(searchParams.get("timeframe")),
      activities: parseMultiParam(searchParams, "activities"),
      visitors: parseMultiParam(searchParams, "visitors"),
    };
    const cfg = getConfig();

    const table = await getMainTable({ search, filters, exportAll: true });
    const bytes = await buildExcelBuffer(table, "Main Submissions");
    const filename = `${cfg.odkFormId}_table1_submissions_${timestampSlug()}.xlsx`;

    return new NextResponse(Buffer.from(bytes), {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: `MongoDB export failed: ${message}` }, { status: 503 });
  }
}
