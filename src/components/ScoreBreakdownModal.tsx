"use client";

import Link from "next/link";
import { ShieldCheck, X, ArrowRight, Clock, DollarSign, MapPin } from "lucide-react";
import type { CandidateWithScore } from "@/lib/types";

interface Props {
  candidate: CandidateWithScore | null;
  onClose: () => void;
}

export function ScoreBreakdownModal({ candidate, onClose }: Props) {
  if (!candidate) return null;
  const { score } = candidate;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F2942]/50 p-4"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-lg border border-slate-200 bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold text-slate-900">
                {candidate.firstName} {candidate.lastName}
              </h2>
              <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-teal-800">
                {candidate.credentials}
              </span>
            </div>
            <p className="mt-0.5 text-sm text-slate-500">
              {candidate.city}, {candidate.state} • {candidate.commuteZone}
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Summary KPI Strip */}
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3 text-center">
            <div className="text-xs font-semibold text-[#0284C7]">Fit &amp; Retention Score</div>
            <div className="mt-1 text-2xl font-extrabold text-[#0F2942]">
              {score.overallScore}
              <span className="text-sm font-medium text-[#0284C7]">/100</span>
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-center">
            <div className="flex items-center justify-center gap-1 text-xs font-medium text-slate-500">
              <Clock className="h-3.5 w-3.5" /> Pred. Tenure
            </div>
            <div className="mt-1 text-xl font-bold text-slate-900">
              {score.predictedTenureMonths} mo
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-center">
            <div className="flex items-center justify-center gap-1 text-xs font-medium text-slate-500">
              <DollarSign className="h-3.5 w-3.5" /> Cost Tier
            </div>
            <div className="mt-1 text-sm font-bold text-slate-900">
              {score.costEffectivenessTier}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-center">
            <div className="flex items-center justify-center gap-1 text-xs font-medium text-slate-500">
              <MapPin className="h-3.5 w-3.5" /> Speed-to-Bill
            </div>
            <div className="mt-1 text-xl font-bold text-slate-900">
              ~{score.speedToBillDays}d
            </div>
          </div>
        </div>

        {/* Factor Breakdown */}
        <div className="mt-5 space-y-3">
          <h3 className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
            Explainable Factor Breakdown
          </h3>
          {score.factors.map((f) => (
            <div
              key={f.key}
              className="rounded-xl border border-slate-200 bg-white p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="font-semibold text-slate-900">{f.label}</div>
                <div className="flex items-center gap-2 text-sm">
                  <span className="text-xs text-slate-500">Weight: {f.weight}%</span>
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 font-bold text-slate-800">
                    {f.rawScore}/100
                  </span>
                  <span className="text-xs font-semibold text-teal-700">
                    (+{f.weightedContribution} pts)
                  </span>
                </div>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className={`h-full rounded-full ${
                    f.rawScore >= 80
                      ? "bg-teal-600"
                      : f.rawScore >= 65
                        ? "bg-sky-500"
                        : "bg-amber-500"
                  }`}
                  style={{ width: `${f.rawScore}%` }}
                />
              </div>
              <p className="mt-2 text-xs text-slate-700">{f.explanation}</p>
              <p className="mt-1 text-[11px] text-slate-500">
                Benchmark: {f.benchmarkComparison}
              </p>
            </div>
          ))}
        </div>

        {/* EEOC Compliance Notice */}
        <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs text-emerald-900">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
          <div>{score.eeocNotice}</div>
        </div>

        <div className="mt-5 flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
          <button
            onClick={onClose}
            className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Close
          </button>
          <Link
            href={`/interviews/${candidate.id}`}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700"
          >
            Open Interview Copilot
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </div>
  );
}
