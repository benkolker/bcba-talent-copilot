"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowRight, Calculator, DollarSign, ShieldCheck, TrendingUp, Zap } from "lucide-react";

interface Props {
  compact?: boolean;
}

function formatMoney(n: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(n);
}

export function RoiCalculator({ compact = false }: Props) {
  const [annualHires, setAnnualHires] = useState(8);
  const [billableHoursWk, setBillableHoursWk] = useState(27);
  const [reimbursementRate, setReimbursementRate] = useState(115);
  const [agencyFeeAvoided, setAgencyFeeAvoided] = useState(18000);
  const [churnReductionPct, setChurnReductionPct] = useState(35);

  const metrics = useMemo(() => {
    const agencyFeesSaved = annualHires * agencyFeeAvoided;
    // Baseline 28% early churn (7 of 25 historical BCBAs); each avoided churn saves ~$26,000 ($10k sign-on exposure + onboarding/replacement)
    const avoidedChurnHires = annualHires * 0.28 * (churnReductionPct / 100);
    const avoidedChurnSavings = Math.round(avoidedChurnHires * 26000);
    // Dual-licensed / credential-ready hires bill ~4 weeks earlier (14d vs 45d) on 50% of hires
    const earlierRampRevenue = Math.round(
      annualHires * 0.5 * 4 * billableHoursWk * reimbursementRate
    );
    const totalImpact = agencyFeesSaved + avoidedChurnSavings + earlierRampRevenue;

    return {
      agencyFeesSaved,
      avoidedChurnSavings,
      earlierRampRevenue,
      totalImpact,
    };
  }, [annualHires, billableHoursWk, reimbursementRate, agencyFeeAvoided, churnReductionPct]);

  if (compact) {
    return (
      <section className="rounded-lg border border-[#0F2942] bg-[#0F2942] p-5 text-white">
        <div className="font-mono text-[11px] font-semibold uppercase tracking-wider text-sky-300">
          CFO ROI Model (8 Hires / Yr Default)
        </div>
        <div className="mt-2 font-mono text-2xl font-bold text-amber-300">
          {formatMoney(metrics.totalImpact)}
        </div>
        <div className="text-xs font-medium text-slate-200">Projected Annual P&amp;L Impact</div>
        <p className="mt-2.5 text-xs leading-relaxed text-slate-300">
          {formatMoney(metrics.agencyFeesSaved)} agency fees avoided,{" "}
          {formatMoney(metrics.avoidedChurnSavings)} churn and $10k sign-on protected, plus{" "}
          {formatMoney(metrics.earlierRampRevenue)} faster dual-licensed ramp revenue.
        </p>
        <Link
          href="/benchmarks#roi-calculator"
          className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-white px-3.5 py-2 text-xs font-semibold text-[#0F2942] transition hover:bg-slate-100"
        >
          Adjust ROI assumptions
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </section>
    );
  }

  return (
    <section
      id="roi-calculator"
      className="rounded-lg border border-slate-200 bg-white p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <h2 className="text-lg font-bold text-[#0F2942]">
            ABA Hiring &amp; Retention ROI Calculator
          </h2>
          <p className="mt-0.5 text-sm text-slate-600">
            Model annual P&amp;L impact of direct NPI sourcing, lookalike retention screening, and
            dual-licensed RI/MA ramp velocity.
          </p>
        </div>
        <span className="rounded border border-slate-300 bg-slate-50 px-2.5 py-1 font-mono text-xs font-semibold text-[#0F2942]">
          CFO Model
        </span>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-5">
        {/* Sliders */}
        <div className="space-y-4 lg:col-span-2">
          {[
            {
              label: "Annual BCBA Hires",
              value: annualHires,
              display: `${annualHires} BCBAs/yr`,
              min: 2,
              max: 25,
              step: 1,
              onChange: setAnnualHires,
            },
            {
              label: "Target Billable Hours / Week",
              value: billableHoursWk,
              display: `${billableHoursWk} hrs/wk`,
              min: 20,
              max: 32,
              step: 1,
              onChange: setBillableHoursWk,
            },
            {
              label: "Avg Reimbursement / Billable Hr",
              value: reimbursementRate,
              display: `$${reimbursementRate}/hr`,
              min: 85,
              max: 150,
              step: 5,
              onChange: setReimbursementRate,
            },
            {
              label: "Agency Placement Fee Avoided",
              value: agencyFeeAvoided,
              display: formatMoney(agencyFeeAvoided),
              min: 10000,
              max: 25000,
              step: 1000,
              onChange: setAgencyFeeAvoided,
            },
            {
              label: "Early Churn Reduction %",
              value: churnReductionPct,
              display: `${churnReductionPct}%`,
              min: 10,
              max: 65,
              step: 5,
              onChange: setChurnReductionPct,
            },
          ].map((s) => (
            <div key={s.label}>
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#0F2942]">{s.label}</span>
                <span className="rounded-md bg-sky-50 px-2 py-0.5 font-extrabold text-[#0284C7]">
                  {s.display}
                </span>
              </div>
              <input
                type="range"
                min={s.min}
                max={s.max}
                step={s.step}
                value={s.value}
                onChange={(e) => s.onChange(Number(e.target.value))}
                className="mt-1.5 w-full accent-[#0284C7]"
              />
            </div>
          ))}
        </div>

        {/* Live Dollar Output Cards */}
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:col-span-3">
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              Annual Agency Fees Saved
              <DollarSign className="h-4 w-4 text-[#0284C7]" />
            </div>
            <div className="mt-2 text-2xl font-extrabold text-[#0F2942]">
              {formatMoney(metrics.agencyFeesSaved)}
            </div>
            <p className="mt-1 text-[11px] text-slate-500">
              {annualHires} direct registry/enriched hires × {formatMoney(agencyFeeAvoided)} avoided
              agency placement fee
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              Avoided Churn &amp; $10k Sign-On Exposure
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
            </div>
            <div className="mt-2 text-2xl font-extrabold text-emerald-700">
              {formatMoney(metrics.avoidedChurnSavings)}
            </div>
            <p className="mt-1 text-[11px] text-slate-500">
              {churnReductionPct}% reduction in sub-12-mo churn protecting $10k sign-on + onboarding
              investment
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              Earlier Ramp Revenue (Dual-Licensed)
              <Zap className="h-4 w-4 text-amber-500" />
            </div>
            <div className="mt-2 text-2xl font-extrabold text-[#0284C7]">
              {formatMoney(metrics.earlierRampRevenue)}
            </div>
            <p className="mt-1 text-[11px] text-slate-500">
              4 weeks faster speed-to-bill (14d vs. 45d) at {billableHoursWk}h/wk × $
              {reimbursementRate}/hr
            </p>
          </div>

          <div className="rounded-2xl border border-[#0F2942] bg-[#0F2942] p-4 text-white shadow-md">
            <div className="flex items-center justify-between text-xs font-semibold text-sky-200">
              Total Projected Annual P&amp;L Impact
              <TrendingUp className="h-4 w-4 text-amber-400" />
            </div>
            <div className="mt-2 text-3xl font-extrabold text-amber-400">
              {formatMoney(metrics.totalImpact)}
            </div>
            <p className="mt-1 text-[11px] text-slate-300">
              Combined direct fee avoidance, retention protection, and faster RI/MA billable ramp
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
