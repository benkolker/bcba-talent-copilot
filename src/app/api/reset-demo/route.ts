import { NextResponse } from "next/server";
import { resetDemoDatabase } from "@/lib/db";

export async function POST() {
  try {
    const summary = resetDemoDatabase();
    return NextResponse.json({ ok: true, ...summary });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Failed to reset demo database" },
      { status: 500 }
    );
  }
}
