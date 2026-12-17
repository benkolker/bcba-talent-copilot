"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from "recharts";
import { ArrowRight, Loader2, RotateCcw, Save } from "lucide-react";
import { ScoreBreakdownModal } from "@/components/ScoreBreakdownModal";
import { RoiCalculator } from "@/components/RoiCalculator";
import { useToast } from "@/components/ToastProvider";
import type { CandidateWithScore, HistoricalBCBA, ScoringWeights } from "@/lib/types";

interface CohortSummary {
  count: number;
  avgTenureMonths: number;
  avgBillableHours: number;
  avgUtilizationPct: number;
  avgCostPerBillableHr: number;
  avgRbtRetentionPct: number;
  avgDriveMiles: number;
  dualLicensedPct: number;
}

interface BenchmarkResponse {
  historical: HistoricalBCBA[];
  weights: ScoringWeights;
  candidates: CandidateWithScore[];
  cohorts: {
    topQuartile: CohortSummary;
    corePerformer: CohortSummary;
    earlyChurn: CohortSummary;
  };
}

const STRATEGY_PRESETS: {
  id: string;
  label: string;
  weights: ScoringWeights;
}[] = [
  {
    id: "balanced",
    label: "Balanced Default",
    weights: { retentionSimilarity: 35, costEfficiency: 25, territoryFit: 20, dualLicensure: 20 },
  },
  {
    id: "retention",
    label: "Maximize 24-Mo Retention",
    weights: { retentionSimilarity: 50, costEfficiency: 15, territoryFit: 25, dualLicensure: 10 },
  },
  {
    id: "speed",
    label: "Fastest Time-to-Bill (Dual RI+MA)",
    weights: { retentionSimilarity: 20, costEfficiency: 15, territoryFit: 15, dualLicensure: 50 },
  },
  {
    id: "cost",
    label: "Lowest Cost-per-Billable-Hour",
    weights: { retentionSimilarity: 20, costEfficiency: 50, territoryFit: 20, dualLicensure: 10 },
  },
];

export default function BenchmarksPage() {
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState<"roi" | "scoring" | "history">("roi");
  const [data, setData] = useState<BenchmarkResponse | null>(null);
  const [weights, setWeights] = useState<ScoringWeights>({
    retentionSimilarity: 35,
    costEfficiency: 25,
    territoryFit: 20,
    dualLicensure: 20,
  });
  const [activePreset, setActivePreset] = useState<string | null>("balanced");
  const [previousScores, setPreviousScores] = useState<Record<string, number>>({});
  const [saving, setSaving] = useState(false);
  const [tierFilter, setTierFilter] = useState<string>("ALL");
  const [selectedCandidate, setSelectedCandidate] = useState<CandidateWithScore | null>(null);

  const loadData = useCallback(async () => {
    const res = await fetch("/api/benchmarks");
    const json = (await res.json()) as BenchmarkResponse;
    setData(json);
    setWeights(json.weights);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleSaveWeights(nextWeights: ScoringWeights, presetLabel?: string) {
    setSaving(true);
    try {
      if (data) {
        const snap: Record<string, number> = {};
        data.candidates.forEach((c) => {
          snap[c.id] = c.score.overallScore;
        });
        setPreviousScores(snap);
      }

      const res = await fetch("/api/benchmarks", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(nextWeights),
      });
      const json = await res.json();
      if (res.ok && data) {
        setData({ ...data, weights: json.weights, candidates: json.candidates });
        setWeights(json.weights);
        toast({
          title: presetLabel ? `Applied "${presetLabel}"` : "Weights saved",
          description: "Re-ranked all candidates with live score changes.",
          variant: "success",
        });
      }
    } finally {
      setSaving(false);
    }
  }

  const executiveInsights = useMemo(() => {
    if (!data) return null;
    const hist = data.historical;
    const avg = (arr: HistoricalBCBA[], fn: (h: HistoricalBCBA) => number) =>
      arr.length ? arr.reduce((s, h) => s + fn(h), 0) / arr.length : 0;

    const tightTenure = avg(hist.filter((h) => h.avgDriveMiles <= 15), (h) => h.tenureMonths);
    const wideTenure = avg(hist.filter((h) => h.avgDriveMiles > 25), (h) => h.tenureMonths);
    const tightRbt = avg(hist.filter((h) => h.avgDriveMiles <= 15), (h) => h.rbtRetentionPct);
    const wideRbt = avg(hist.filter((h) => h.avgDriveMiles > 25), (h) => h.rbtRetentionPct);

    const duals = hist.filter((h) => h.dualLicensed);
    const singles = hist.filter((h) => !h.dualLicensed);
    const dualUtil = avg(duals, (h) => h.billableUtilizationPct);
    const singleUtil = avg(singles, (h) => h.billableUtilizationPct);
    const dualTenure = avg(duals, (h) => h.tenureMonths);

    const hybridCenterCost = avg(
      hist.filter((h) => h.settingPreference !== "Home"),
      (h) => h.costPerBillableHour
    );
    const homeOnlyCost = avg(
      hist.filter((h) => h.settingPreference === "Home"),
      (h) => h.costPerBillableHour
    );

    return {
      tightTenure: tightTenure.toFixed(1),
      wideTenure: wideTenure.toFixed(1),
      tenureMultiplier: (tightTenure / Math.max(1, wideTenure)).toFixed(1),
      tightRbt: Math.round(tightRbt),
      wideRbt: Math.round(wideRbt),
      dualUtil: dualUtil.toFixed(1),
      singleUtil: singleUtil.toFixed(1),
      dualTenure: dualTenure.toFixed(1),
      dualCount: duals.length,
      hybridCenterCost: hybridCenterCost.toFixed(1),
      homeOnlyCost: homeOnlyCost.toFixed(1),
    };
  }, [data]);

  const comparisonChartData = useMemo(() => {
    if (!data) return [];
    const { topQuartile, corePerformer, earlyChurn } = data.cohorts;
    return [
      {
        metric: "Avg Tenure (mo)",
        "Top Quartile": topQuartile.avgTenureMonths,
        "Core Performer": corePerformer.avgTenureMonths,
        "Early Churn": earlyChurn.avgTenureMonths,
      },
      {
        metric: "Utilization (%)",
        "Top Quartile": topQuartile.avgUtilizationPct,
        "Core Performer": corePerformer.avgUtilizationPct,
        "Early Churn": earlyChurn.avgUtilizationPct,
      },
      {
        metric: "RBT Retention (%)",
        "Top Quartile": topQuartile.avgRbtRetentionPct,
        "Core Performer": corePerformer.avgRbtRetentionPct,
        "Early Churn": earlyChurn.avgRbtRetentionPct,
      },
      {
        metric: "Dual-Licensed (%)",
        "Top Quartile": topQuartile.dualLicensedPct,
        "Core Performer": corePerformer.dualLicensedPct,
        "Early Churn": earlyChurn.dualLicensedPct,
      },
      {
        metric: "Drive Radius (mi)",
        "Top Quartile": topQuartile.avgDriveMiles,
        "Core Performer": corePerformer.avgDriveMiles,
        "Early Churn": earlyChurn.avgDriveMiles,
      },
    ];
  }, [data]);

  const scatterGroups = useMemo(() => {
    if (!data) return { top: [], core: [], churn: [] };
    return {
      top: data.historical.filter((h) => h.performanceTier === "Top Quartile"),
      core: data.historical.filter((h) => h.performanceTier === "Core Performer"),
      churn: data.historical.filter((h) => h.performanceTier === "Early Churn"),
    };
  }, [data]);

  const sortedCandidates = useMemo(() => {
    if (!data) return [];
    return [...data.candidates].sort((a, b) => b.score.overallScore - a.score.overallScore);
  }, [data]);

  const filteredHistorical = useMemo(() => {
    if (!data) return [];
    if (tierFilter === "ALL") return data.historical;
    return data.historical.filter((h) => h.performanceTier === tierFilter);
  }, [data, tierFilter]);

  if (!data || !executiveInsights) {
    return (
      <div className="flex items-center justify-center py-24 text-sm text-slate-600">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#0284C7]" />
        Loading ROI model and 25 historical BCBAs...
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="font-mono text-xs font-semibold uppercase tracking-wider text-[#0284C7]">
            Step 2 of 4
          </div>
          <h1 className="mt-1 text-2xl font-bold text-[#0F2942]">
            Hiring ROI &amp; Candidate Scoring
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            See what keeps BCBAs for 3+ years, calculate annual P&amp;L savings, and rank your
            pipeline with EEOC-safe weights.
          </p>
        </div>
        <Link
          href="/outreach"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-[#0F2942] hover:border-[#0284C7] hover:text-[#0284C7]"
        >
          Next: Outreach
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      {/* Focused 3-Tab Switcher */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
        {[
          { id: "roi" as const, label: "Savings & ROI Calculator" },
          { id: "scoring" as const, label: "Rank Candidates" },
          { id: "history" as const, label: "Historical Data (25 BCBAs)" },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`rounded-md px-4 py-2 text-sm font-semibold transition ${
              activeTab === tab.id
                ? "bg-[#0F2942] text-white"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: SAVINGS & ROI CALCULATOR */}
      {activeTab === "roi" && (
        <div className="space-y-6">
          <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="rounded-lg border border-slate-200 border-t-4 border-t-[#0284C7] bg-white p-5">
              <div className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                Short Commutes Keep BCBAs
              </div>
              <div className="mt-2 font-mono text-xl font-bold text-[#0F2942]">
                {executiveInsights.tenureMultiplier}× Longer Tenure (&le;15 mi)
              </div>
              <p className="mt-2 text-sm leading-relaxed text-slate-700">
                Clinicians within 15 miles stay <strong>{executiveInsights.tightTenure} mo</strong>{" "}
                with <strong>{executiveInsights.tightRbt}%</strong> RBT retention, vs.{" "}
                <strong>{executiveInsights.wideTenure} mo</strong> beyond 25 miles.
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 border-t-4 border-t-amber-500 bg-white p-5">
              <div className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                Dual-Licensed RI + MA Ramp
              </div>
              <div className="mt-2 font-mono text-xl font-bold text-[#0F2942]">
                {executiveInsights.dualUtil}% Utilization
              </div>
              <p className="mt-2 text-sm leading-relaxed text-slate-700">
                Dual-licensed hires (n={executiveInsights.dualCount}) average{" "}
                <strong>{executiveInsights.dualTenure} mo</strong> tenure and bill{" "}
                <strong>3× faster</strong> (~14 days vs. 45 days).
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 border-t-4 border-t-emerald-600 bg-white p-5">
              <div className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                Hybrid Beats Home-Only Cost
              </div>
              <div className="mt-2 font-mono text-xl font-bold text-[#0F2942]">
                ${executiveInsights.hybridCenterCost}/hr vs. ${executiveInsights.homeOnlyCost}/hr
              </div>
              <p className="mt-2 text-sm leading-relaxed text-slate-700">
                Hybrid and Center BCBAs deliver lower cost per billable hour than Home-only
                territories with heavy drive time.
              </p>
            </div>
          </section>

          <RoiCalculator />
        </div>
      )}

      {/* TAB 2: RANK CANDIDATES */}
      {activeTab === "scoring" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-5">
            <h2 className="text-base font-bold text-[#0F2942]">Choose Hiring Priority</h2>
            <p className="mt-1 text-xs text-slate-600">
              Click a strategy preset or adjust sliders to re-rank your pipeline. Zero demographic
              inputs are used.
            </p>

            <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {STRATEGY_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  disabled={saving}
                  onClick={() => {
                    setActivePreset(preset.id);
                    setWeights(preset.weights);
                    handleSaveWeights(preset.weights, preset.label);
                  }}
                  className={`rounded-md border px-3 py-2 text-left text-xs font-semibold transition ${
                    activePreset === preset.id
                      ? "border-[#0284C7] bg-sky-50 text-[#0F2942]"
                      : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="mt-5 space-y-4 border-t border-slate-100 pt-4">
              {[
                { key: "retentionSimilarity" as const, label: "Retention Match" },
                { key: "costEfficiency" as const, label: "Cost Efficiency" },
                { key: "territoryFit" as const, label: "Short Commute Radius" },
                { key: "dualLicensure" as const, label: "Dual RI + MA Licensure" },
              ].map((slider) => (
                <div key={slider.key}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#0F2942]">{slider.label}</span>
                    <span className="font-mono font-bold text-[#0284C7]">
                      {weights[slider.key]}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={60}
                    step={5}
                    value={weights[slider.key]}
                    onChange={(e) => {
                      setActivePreset(null);
                      setWeights((prev) => ({
                        ...prev,
                        [slider.key]: Number(e.target.value),
                      }));
                    }}
                    className="mt-1 w-full accent-[#0284C7]"
                  />
                </div>
              ))}
            </div>

            <div className="mt-5 flex items-center gap-2">
              <button
                onClick={() => handleSaveWeights(weights)}
                disabled={saving}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md bg-[#0F2942] px-3 py-2 text-xs font-semibold text-white hover:bg-[#0284C7] disabled:opacity-60"
              >
                {saving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Save className="h-3.5 w-3.5" />
                )}
                Save &amp; Re-Rank
              </button>
              <button
                onClick={() => {
                  setActivePreset("balanced");
                  const defaults = STRATEGY_PRESETS[0].weights;
                  setWeights(defaults);
                  handleSaveWeights(defaults, "Balanced Default");
                }}
                className="rounded-md border border-slate-300 p-2 text-slate-600 hover:bg-slate-50"
                title="Reset weights"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>
          </section>

          <section className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-7">
            <h2 className="text-base font-bold text-[#0F2942]">Ranked Candidates</h2>
            <p className="mt-0.5 text-xs text-slate-600">
              Click any score to see the exact factor breakdown.
            </p>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold uppercase text-slate-600">
                    <th className="pb-2.5 pr-3">Candidate</th>
                    <th className="pb-2.5 pr-3">Commute</th>
                    <th className="pb-2.5 pr-3">Est. Tenure</th>
                    <th className="pb-2.5 text-right">Match Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {sortedCandidates.map((c) => {
                    const prev = previousScores[c.id];
                    const delta = prev !== undefined ? c.score.overallScore - prev : 0;
                    return (
                      <tr key={c.id} className="hover:bg-slate-50">
                        <td className="py-3 pr-3">
                          <div className="font-semibold text-[#0F2942]">
                            {c.firstName} {c.lastName}
                          </div>
                          <div className="text-xs text-slate-600">
                            {c.city}, {c.state} • {c.expectedComp}
                          </div>
                        </td>
                        <td className="py-3 pr-3 text-xs text-slate-700">
                          {c.estimatedDriveMiles} mi
                        </td>
                        <td className="py-3 pr-3 font-mono text-xs font-semibold text-[#0F2942]">
                          ~{c.score.predictedTenureMonths} mo
                        </td>
                        <td className="py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {delta !== 0 && (
                              <span
                                className={`rounded px-1.5 py-0.5 font-mono text-xs font-bold ${
                                  delta > 0
                                    ? "bg-emerald-100 text-emerald-800"
                                    : "bg-rose-100 text-rose-700"
                                }`}
                              >
                                {delta > 0 ? `+${delta}` : delta}
                              </span>
                            )}
                            <button
                              onClick={() => setSelectedCandidate(c)}
                              className="rounded-md bg-[#0284C7] px-2.5 py-1 font-mono text-xs font-bold text-white hover:bg-[#0F2942]"
                            >
                              {c.score.overallScore}/100
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* TAB 3: HISTORICAL DATA (25 BCBAs) */}
      {activeTab === "history" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section className="rounded-lg border border-slate-200 bg-white p-5">
              <h2 className="text-base font-bold text-[#0F2942]">
                Top Performers vs. Early Churners
              </h2>
              <div className="mt-4 h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={comparisonChartData}
                    margin={{ top: 10, right: 16, left: 0, bottom: 5 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="metric" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="Top Quartile" fill="#0F2942" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="Core Performer" fill="#0284C7" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="Early Churn" fill="#e11d48" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="rounded-lg border border-slate-200 bg-white p-5">
              <h2 className="text-base font-bold text-[#0F2942]">
                Drive Radius (mi) vs. Cost per Billable Hour ($)
              </h2>
              <div className="mt-4 h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ScatterChart margin={{ top: 10, right: 16, left: 0, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis
                      type="number"
                      dataKey="avgDriveMiles"
                      name="Avg Drive Radius"
                      unit=" mi"
                      tick={{ fontSize: 11 }}
                    />
                    <YAxis
                      type="number"
                      dataKey="costPerBillableHour"
                      name="Cost/Billable Hr"
                      unit="$"
                      domain={[55, 120]}
                      tick={{ fontSize: 11 }}
                    />
                    <ZAxis type="number" dataKey="tenureMonths" range={[60, 260]} name="Tenure (mo)" />
                    <Tooltip cursor={{ strokeDasharray: "3 3" }} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Scatter name="Top Quartile" data={scatterGroups.top} fill="#0F2942" />
                    <Scatter name="Core Performer" data={scatterGroups.core} fill="#0284C7" />
                    <Scatter name="Early Churn" data={scatterGroups.churn} fill="#e11d48" />
                  </ScatterChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>

          <section className="rounded-lg border border-slate-200 bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
              <h2 className="text-base font-bold text-[#0F2942]">
                Anonymized Historical Dataset ({filteredHistorical.length} of 25)
              </h2>
              <select
                value={tierFilter}
                onChange={(e) => setTierFilter(e.target.value)}
                className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
              >
                <option value="ALL">All Tiers (25)</option>
                <option value="Top Quartile">Top Quartile</option>
                <option value="Core Performer">Core Performer</option>
                <option value="Early Churn">Early Churn</option>
              </select>
            </div>

            <div className="mt-3 max-h-80 overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-3 py-2 font-semibold">ID</th>
                    <th className="px-3 py-2 font-semibold">Region</th>
                    <th className="px-3 py-2 font-semibold">Tenure</th>
                    <th className="px-3 py-2 font-semibold">Cost / Hr</th>
                    <th className="px-3 py-2 font-semibold">RBT Ret.</th>
                    <th className="px-3 py-2 font-semibold">Radius</th>
                    <th className="px-3 py-2 font-semibold">Dual RI+MA</th>
                    <th className="px-3 py-2 font-semibold">Tier</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredHistorical.map((h) => (
                    <tr key={h.id} className="hover:bg-slate-50">
                      <td className="px-3 py-2 font-mono font-semibold text-[#0F2942]">{h.anonCode}</td>
                      <td className="px-3 py-2 text-slate-700">
                        {h.region} ({h.state})
                      </td>
                      <td className="px-3 py-2 font-mono text-[#0F2942]">{h.tenureMonths} mo</td>
                      <td className="px-3 py-2 font-mono font-semibold text-[#0F2942]">
                        ${h.costPerBillableHour.toFixed(1)}
                      </td>
                      <td className="px-3 py-2 text-slate-700">{h.rbtRetentionPct}%</td>
                      <td className="px-3 py-2 text-slate-700">{h.avgDriveMiles} mi</td>
                      <td className="px-3 py-2">{h.dualLicensed ? "Yes" : "No"}</td>
                      <td className="px-3 py-2 font-semibold text-slate-700">{h.performanceTier}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      <ScoreBreakdownModal
        candidate={selectedCandidate}
        onClose={() => setSelectedCandidate(null)}
      />
    </div>
  );
}
