import { NextRequest, NextResponse } from "next/server";
import {
  getScoringWeights,
  listCandidates,
  listHistoricalBcbas,
  saveScoringWeights,
} from "@/lib/db";
import { scoreCandidate } from "@/lib/scoring";
import type { HistoricalBCBA, ScoringWeights } from "@/lib/types";

function summarizeCohort(rows: HistoricalBCBA[]) {
  const n = Math.max(1, rows.length);
  return {
    count: rows.length,
    avgTenureMonths: Number((rows.reduce((s, r) => s + r.tenureMonths, 0) / n).toFixed(1)),
    avgBillableHours: Number((rows.reduce((s, r) => s + r.billableHoursWk, 0) / n).toFixed(1)),
    avgUtilizationPct: Number((rows.reduce((s, r) => s + r.billableUtilizationPct, 0) / n).toFixed(1)),
    avgCostPerBillableHr: Number((rows.reduce((s, r) => s + r.costPerBillableHour, 0) / n).toFixed(2)),
    avgRbtRetentionPct: Number((rows.reduce((s, r) => s + r.rbtRetentionPct, 0) / n).toFixed(1)),
    avgDriveMiles: Number((rows.reduce((s, r) => s + r.avgDriveMiles, 0) / n).toFixed(1)),
    dualLicensedPct: Math.round((rows.filter((r) => r.dualLicensed).length / n) * 100),
  };
}

export async function GET() {
  const historical = listHistoricalBcbas();
  const weights = getScoringWeights();
  const candidates = listCandidates().map((c) => ({
    ...c,
    score: scoreCandidate(c, historical, weights),
  }));

  const topQuartile = historical.filter((h) => h.performanceTier === "Top Quartile");
  const corePerformers = historical.filter((h) => h.performanceTier === "Core Performer");
  const earlyChurners = historical.filter((h) => h.performanceTier === "Early Churn");

  return NextResponse.json({
    historical,
    weights,
    candidates,
    cohorts: {
      topQuartile: summarizeCohort(topQuartile),
      corePerformer: summarizeCohort(corePerformers),
      earlyChurn: summarizeCohort(earlyChurners),
    },
  });
}

export async function PUT(request: NextRequest) {
  try {
    const body = (await request.json()) as Partial<ScoringWeights>;
    const weights: ScoringWeights = {
      retentionSimilarity: Math.max(0, Math.min(100, Number(body.retentionSimilarity ?? 35))),
      costEfficiency: Math.max(0, Math.min(100, Number(body.costEfficiency ?? 25))),
      territoryFit: Math.max(0, Math.min(100, Number(body.territoryFit ?? 20))),
      dualLicensure: Math.max(0, Math.min(100, Number(body.dualLicensure ?? 20))),
    };

    const saved = saveScoringWeights(weights);
    const historical = listHistoricalBcbas();
    const candidates = listCandidates().map((c) => ({
      ...c,
      score: scoreCandidate(c, historical, saved),
    }));

    return NextResponse.json({ weights: saved, candidates });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save weights" },
      { status: 400 }
    );
  }
}
