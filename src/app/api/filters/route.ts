import { NextResponse } from "next/server";
import { getFilterOptions, getSummary } from "@/lib/data-service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const [options, summary] = await Promise.all([getFilterOptions(), getSummary()]);
  return NextResponse.json({
    ...options,
    summary,
  });
}
