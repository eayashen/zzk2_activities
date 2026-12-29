import { NextRequest, NextResponse } from "next/server";
import {
  getActivitiesAnalytics,
  getAdoptedAnalytics,
  getCalendarAnalytics,
  getDashboardAnalytics,
  getInterestedAnalytics,
} from "@/lib/analytics-service";
import { FilterParams, normalizeTimeframe, parseMultiParam } from "@/lib/filters";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const view = (searchParams.get("view") || "dasboard").trim().toLowerCase();
    const filters: FilterParams = {
      district: searchParams.get("district") || "",
      upazila: searchParams.get("upazila") || "",
      timeframe: normalizeTimeframe(searchParams.get("timeframe")),
      activities: parseMultiParam(searchParams, "activities"),
      visitors: parseMultiParam(searchParams, "visitors"),
    };

    if (view === "dasboard" || view === "dashboard") {
      return NextResponse.json(await getDashboardAnalytics(filters));
    }
    if (view === "activities") {
      return NextResponse.json(await getActivitiesAnalytics(filters));
    }
    if (view === "addpted" || view === "adopted") {
      return NextResponse.json(await getAdoptedAnalytics(filters));
    }
    if (view === "interested") {
      return NextResponse.json(await getInterestedAnalytics(filters));
    }
    if (view === "calender" || view === "calendar") {
      return NextResponse.json(await getCalendarAnalytics(filters));
    }

    return NextResponse.json({ error: `Unknown analytics view: ${view}` }, { status: 400 });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json(
      { error: `MongoDB analytics query failed: ${message}` },
      { status: 503 }
    );
  }
}
