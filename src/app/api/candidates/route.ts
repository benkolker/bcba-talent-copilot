import { NextRequest, NextResponse } from "next/server";
import {
  createCandidate,
  getScoringWeights,
  listCandidates,
  listHistoricalBcbas,
} from "@/lib/db";
import { scoreCandidate } from "@/lib/scoring";
import type { Candidate } from "@/lib/types";

export async function GET() {
  const candidates = listCandidates();
  const historical = listHistoricalBcbas();
  const weights = getScoringWeights();

  const scored = candidates.map((c) => ({
    ...c,
    score: scoreCandidate(c, historical, weights),
  }));

  return NextResponse.json({ candidates: scored, weights });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    // Bulk import support (CSV/JSON upload)
    if (Array.isArray(body.candidates)) {
      let imported = 0;
      let deduplicated = 0;
      const results: Candidate[] = [];

      for (const item of body.candidates) {
        if (!item.firstName && !item.lastName && !item.name) continue;
        let firstName = item.firstName || "";
        let lastName = item.lastName || "";
        if (!firstName && item.name) {
          const parts = String(item.name).trim().split(/\s+/);
          firstName = parts[0] || "Unknown";
          lastName = parts.slice(1).join(" ") || "BCBA";
        }
        const res = createCandidate({
          ...item,
          firstName,
          lastName,
          source: item.source || body.source || "CSV/JSON Upload",
        });
        results.push(res.candidate);
        if (res.deduplicated) deduplicated++;
        else imported++;
      }

      return NextResponse.json({ imported, deduplicated, candidates: results });
    }

    // Single candidate import (e.g., from CMS NPPES)
    if (!body.firstName || !body.lastName) {
      return NextResponse.json(
        { error: "firstName and lastName are required" },
        { status: 400 }
      );
    }

    const res = createCandidate(body);
    const historical = listHistoricalBcbas();
    const weights = getScoringWeights();

    return NextResponse.json({
      candidate: {
        ...res.candidate,
        score: scoreCandidate(res.candidate, historical, weights),
      },
      deduplicated: res.deduplicated,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Invalid request" },
      { status: 400 }
    );
  }
}
