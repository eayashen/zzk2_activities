import { NextRequest, NextResponse } from "next/server";
import { getMainTable } from "@/lib/data-service";
import { normalizeTimeframe, parseMultiParam } from "@/lib/filters";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const page = Number.parseInt(searchParams.get("page") || "1", 10) || 1;
    const pageSize = Number.parseInt(searchParams.get("page_size") || "0", 10) || undefined;
    const search = searchParams.get("q") || "";
    const filters = {
      district: searchParams.get("district") || "",
      upazila: searchParams.get("upazila") || "",
      timeframe: normalizeTimeframe(searchParams.get("timeframe")),
      activities: parseMultiParam(searchParams, "activities"),
      visitors: parseMultiParam(searchParams, "visitors"),
    };

    const result = await getMainTable({ page, pageSize, search, filters });
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: `MongoDB query failed: ${message}` }, { status: 503 });
  }
}
