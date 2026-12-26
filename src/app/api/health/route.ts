import { NextResponse } from "next/server";
import { getSummary } from "@/lib/data-service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const summary = await getSummary();
  return NextResponse.json({
    ok: summary.connected,
    mongodbDb: summary.mongodbDb,
    mongodbCollection: summary.mongodbCollection,
    mainCount: summary.mainCount,
    repeatCount: summary.repeatCount,
  });
}
