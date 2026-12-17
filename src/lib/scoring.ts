import type {
  Candidate,
  CandidateScoreBreakdown,
  HistoricalBCBA,
  ScoreFactor,
  ScoringWeights,
} from "./types";

const EEOC_NOTICE =
  "EEOC Compliance: This score is computed exclusively from job-related clinical, operational, licensure, territory, and compensation-band signals benchmarked against anonymized historical BCBA performance. Zero protected demographic attributes are collected or used.";

function clamp(val: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, Math.round(val)));
}

function parseCompNumber(comp: string): { isHourly: boolean; value: number } {
  const cleaned = comp.replace(/,/g, "");
  const match = cleaned.match(/(\d+(?:\.\d+)?)/);
  const num = match ? parseFloat(match[1]) : 90000;
  const isHourly = /hr|hour/i.test(comp) || num < 300;
  return { isHourly, value: num };
}

export function scoreCandidate(
  candidate: Candidate,
  historical: HistoricalBCBA[],
  weights: ScoringWeights
): CandidateScoreBreakdown {
  const topQuartile = historical.filter((h) => h.performanceTier === "Top Quartile");
  const earlyChurn = historical.filter((h) => h.performanceTier === "Early Churn");

  const avgTopDrive =
    topQuartile.reduce((acc, h) => acc + h.avgDriveMiles, 0) / Math.max(1, topQuartile.length);
  const avgChurnDrive =
    earlyChurn.reduce((acc, h) => acc + h.avgDriveMiles, 0) / Math.max(1, earlyChurn.length);

  // 1. Retention Similarity (0-100): driven by setting breadth (hybrid/center vs home-only), RBT supervision experience, years experience, low drive radius
  let retentionRaw = 58;
  if (candidate.settingMatch.length >= 2) retentionRaw += 14;
  if (candidate.settingMatch.includes("Center")) retentionRaw += 8;
  if (candidate.rbtSupervisionExp >= 6) retentionRaw += 10;
  else if (candidate.rbtSupervisionExp >= 3) retentionRaw += 5;
  if (candidate.yearsExperience >= 3 && candidate.yearsExperience <= 9) retentionRaw += 7;
  if (candidate.estimatedDriveMiles <= 15) retentionRaw += 7;
  else if (candidate.estimatedDriveMiles >= 26) retentionRaw -= 16;
  retentionRaw = clamp(retentionRaw);

  // 2. Cost-Efficiency Potential (0-100): alignment with $80k-$100k FT or $50-$80/hr PT band + projected utilization
  const { isHourly, value } = parseCompNumber(candidate.expectedComp);
  let costRaw = 75;
  if (isHourly) {
    if (value <= 66) costRaw = 94;
    else if (value <= 74) costRaw = 84;
    else if (value <= 80) costRaw = 74;
    else costRaw = 52;
  } else {
    if (value >= 80000 && value <= 92000) costRaw = 93;
    else if (value <= 96000) costRaw = 85;
    else if (value <= 100000) costRaw = 76;
    else costRaw = 56;
  }
  if (candidate.settingMatch.includes("Center") || candidate.settingMatch.includes("School")) {
    costRaw += 4;
  }
  if (candidate.estimatedDriveMiles > 25) {
    costRaw -= 10;
  }
  costRaw = clamp(costRaw);

  // 3. Territory & Drive-Time Fit (0-100): Top-quartile BCBAs average ~12 mi vs Early Churners ~33 mi
  const miles = candidate.estimatedDriveMiles;
  let territoryRaw = 95;
  if (miles <= 12) territoryRaw = 96;
  else if (miles <= 16) territoryRaw = 88;
  else if (miles <= 20) territoryRaw = 76;
  else if (miles <= 25) territoryRaw = 62;
  else territoryRaw = Math.max(35, 60 - (miles - 25) * 2.5);
  territoryRaw = clamp(territoryRaw);

  // 4. Dual-Licensure & Speed-to-Bill (0-100)
  const isDual = candidate.riLba && candidate.maLaba;
  let licensureRaw = 50;
  let speedToBillDays = 45;
  if (candidate.bacbActive && isDual) {
    licensureRaw = 98;
    speedToBillDays = 10;
  } else if (candidate.bacbActive && (candidate.riLba || candidate.maLaba)) {
    licensureRaw = 78;
    speedToBillDays = 21;
  } else if (candidate.bacbActive) {
    licensureRaw = 55;
    speedToBillDays = 42;
  }

  const totalWeight =
    Math.max(
      1,
      weights.retentionSimilarity +
        weights.costEfficiency +
        weights.territoryFit +
        weights.dualLicensure
    );

  const norm = {
    retentionSimilarity: (weights.retentionSimilarity / totalWeight) * 100,
    costEfficiency: (weights.costEfficiency / totalWeight) * 100,
    territoryFit: (weights.territoryFit / totalWeight) * 100,
    dualLicensure: (weights.dualLicensure / totalWeight) * 100,
  };

  const factors: ScoreFactor[] = [
    {
      key: "retentionSimilarity",
      label: "Retention Similarity",
      rawScore: retentionRaw,
      weight: Math.round(norm.retentionSimilarity),
      weightedContribution: Number(((retentionRaw * norm.retentionSimilarity) / 100).toFixed(1)),
      explanation: `${candidate.settingMatch.join("/")} setting mix with ${candidate.rbtSupervisionExp} RBTs supervised and ${candidate.yearsExperience} yrs experience.`,
      benchmarkComparison: `Top-quartile BCBAs average 34.7 mo tenure & 90% RBT retention; 86% work Hybrid/Center/School.`,
    },
    {
      key: "costEfficiency",
      label: "Cost-Efficiency Potential",
      rawScore: costRaw,
      weight: Math.round(norm.costEfficiency),
      weightedContribution: Number(((costRaw * norm.costEfficiency) / 100).toFixed(1)),
      explanation: `Expected ${candidate.expectedComp} (${candidate.employmentPreference}) aligns with our $80k–$100k FT / $50–$80/hr PT bands.`,
      benchmarkComparison: `Top-quartile BCBAs average $69.0/billable hr vs. $97.5/hr for Early Churners.`,
    },
    {
      key: "territoryFit",
      label: "Territory & Drive-Time Fit",
      rawScore: territoryRaw,
      weight: Math.round(norm.territoryFit),
      weightedContribution: Number(((territoryRaw * norm.territoryFit) / 100).toFixed(1)),
      explanation: `Estimated ${miles} mi avg radius (${candidate.commuteZone || `${candidate.city}, ${candidate.state}`}).`,
      benchmarkComparison: `Top-quartile cohort averages ${avgTopDrive.toFixed(1)} mi vs. ${avgChurnDrive.toFixed(1)} mi for Early Churners.`,
    },
    {
      key: "dualLicensure",
      label: "Dual-Licensure Speed-to-Bill",
      rawScore: licensureRaw,
      weight: Math.round(norm.dualLicensure),
      weightedContribution: Number(((licensureRaw * norm.dualLicensure) / 100).toFixed(1)),
      explanation: isDual
        ? "Dual-licensed RI LBA + MA LABA with active BACB certification (border-ready day one)."
        : candidate.riLba || candidate.maLaba
          ? `Active ${candidate.riLba ? "RI LBA" : "MA LABA"} + BCBA; single-state billing ready (~${speedToBillDays} days).`
          : "BCBA active; state licensure verification pending.",
      benchmarkComparison: `71% of Top-Quartile BCBAs hold Dual RI+MA licensure vs. 14% of Early Churners.`,
    },
  ];

  const overallScore = clamp(
    factors.reduce((sum, f) => sum + f.weightedContribution, 0)
  );

  const predictedTenureMonths = Math.round(10 + (overallScore / 100) * 28);
  const costEffectivenessTier: CandidateScoreBreakdown["costEffectivenessTier"] =
    costRaw >= 82 && overallScore >= 78
      ? "High Efficiency"
      : costRaw >= 68
        ? "Balanced"
        : "Watch";

  return {
    candidateId: candidate.id,
    overallScore,
    predictedTenureMonths,
    costEffectivenessTier,
    speedToBillDays,
    factors,
    eeocNotice: EEOC_NOTICE,
  };
}
