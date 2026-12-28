import { NextRequest, NextResponse } from "next/server";
import { getConfig } from "@/lib/config";
import { getSecondaryTable } from "@/lib/data-service";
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
    const repeatGroup = searchParams.get("repeat_group") || "";
    const filters = {
      district: searchParams.get("district") || "",
      upazila: searchParams.get("upazila") || "",
      timeframe: normalizeTimeframe(searchParams.get("timeframe")),
      activities: parseMultiParam(searchParams, "activities"),
      visitors: parseMultiParam(searchParams, "visitors"),
    };
    const cfg = getConfig();

    const table = await getSecondaryTable({ search, repeatGroup, filters, exportAll: true });
    const sheetLabel = table.modeActive === "repeat" ? "Repeat Records" : "Secondary Records";
    const bytes = await buildExcelBuffer(table, sheetLabel);

    let suffix = table.modeActive === "repeat" ? "repeats" : "secondary";
    if (repeatGroup.trim()) {
      const safeGroup = repeatGroup.trim().replace(/[^a-zA-Z0-9_-]/g, "_");
      suffix = `${suffix}_${safeGroup}`;
    }
    const filename = `${cfg.odkFormId}_table2_${suffix}_${timestampSlug()}.xlsx`;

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
