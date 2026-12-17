import { NextResponse } from "next/server";
import { isLiveAIEnabled } from "@/lib/ai";
import { listCandidates, listHistoricalBcbas } from "@/lib/db";

export async function GET() {
  const liveAi = isLiveAIEnabled();
  const candidates = listCandidates();
  const historical = listHistoricalBcbas();
  return NextResponse.json({
    liveAi,
    modeLabel: liveAi ? "Live AI" : "Demo Mode",
    model: liveAi ? "gemini-2.5-flash" : "deterministic-fallback",
    candidateCount: candidates.length,
    historicalCount: historical.length,
  });
}
