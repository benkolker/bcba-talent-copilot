import Link from "next/link";
import { ArrowRight } from "lucide-react";
import {
  getScoringWeights,
  listCandidates,
  listHistoricalBcbas,
} from "@/lib/db";
import { scoreCandidate } from "@/lib/scoring";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const historical = listHistoricalBcbas();
  const weights = getScoringWeights();
  const candidates = listCandidates()
    .map((c) => ({ ...c, score: scoreCandidate(c, historical, weights) }))
    .sort((a, b) => b.score.overallScore - a.score.overallScore);

  const dualCount = candidates.filter((c) => c.riLba && c.maLaba).length;

  return (
    <div className="mx-auto max-w-6xl space-y-10">
      {/* 1. Plain-English Executive Summary */}
      <section className="rounded-lg border border-[#0F2942] bg-[#0F2942] px-6 py-8 text-white sm:px-8">
        <div className="max-w-3xl">
          <div className="font-mono text-xs uppercase tracking-wider text-sky-300">
            RI &amp; MA ABA Clinical Hiring Platform
          </div>
          <h1 className="mt-2 text-3xl font-bold tracking-tight">
            Hire &amp; Retain RI/MA BCBAs Without Agency Fees
          </h1>
          <p className="mt-3 text-base leading-relaxed text-slate-200">
            Four simple steps: find licensed Behavior Analysts directly from public registries,
            predict who will stay 2+ years, send low-pressure outreach, and grade interviews live.
          </p>
        </div>

        {/* 3 Clear Business Numbers */}
        <div className="mt-7 grid grid-cols-1 gap-4 border-t border-white/15 pt-6 sm:grid-cols-3">
          <div>
            <div className="font-mono text-2xl font-bold text-amber-300">$214,064 / yr</div>
            <div className="mt-0.5 text-sm text-slate-200">
              Projected annual savings (8 hires/yr vs. staffing agencies)
            </div>
          </div>
          <div>
            <div className="font-mono text-2xl font-bold text-white">
              {candidates.length} BCBAs ({dualCount} Dual RI+MA)
            </div>
            <div className="mt-0.5 text-sm text-slate-200">
              Pre-scored against {historical.length} historical clinicians
            </div>
          </div>
          <div>
            <div className="font-mono text-2xl font-bold text-sky-300">~14 Days</div>
            <div className="mt-0.5 text-sm text-slate-200">
              Fast-track to first billable hour for dual-licensed hires
            </div>
          </div>
        </div>
      </section>

      {/* 2. The 4-Step Demo Walkthrough */}
      <section>
        <div className="mb-4">
          <h2 className="text-xl font-bold text-[#0F2942]">How It Works (4-Step Demo)</h2>
          <p className="mt-1 text-sm text-slate-600">
            Walk through these four steps in order to see the complete hiring workflow.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {[
            {
              step: "STEP 1",
              title: "Find Licensed BCBAs",
              desc: "Search the live federal NPI registry for RI & MA Behavior Analysts in one click, verify licenses, and see payer readiness.",
              href: "/sourcing",
              cta: "Open Step 1: Find BCBAs",
            },
            {
              step: "STEP 2",
              title: "See ROI & Score Candidates",
              desc: "Compare what keeps BCBAs for 3+ years vs. early churn, adjust hiring priorities, and model annual P&L savings.",
              href: "/benchmarks",
              cta: "Open Step 2: ROI & Scoring",
            },
            {
              step: "STEP 3",
              title: "Send Personal Outreach",
              desc: "Generate tailored emails, LinkedIn DMs, and texts highlighting $80k–$100k FT, $10k sign-on, and our confidential questionnaire.",
              href: "/outreach",
              cta: "Open Step 3: Outreach",
            },
            {
              step: "STEP 4",
              title: "Run Live Interview & Decide",
              desc: "Stream a live BCBA interview with real-time rubric scoring, follow-up prompts, and a printable 1-page Partner Memo.",
              href: `/interviews/${candidates[0]?.id || "cand-01"}`,
              cta: "Open Step 4: Live Interview",
            },
          ].map((card) => (
            <Link
              key={card.step}
              href={card.href}
              className="group flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-6 transition hover:border-[#0284C7]"
            >
              <div>
                <div className="font-mono text-xs font-semibold tracking-wider text-[#0284C7]">
                  {card.step}
                </div>
                <h3 className="mt-1.5 text-lg font-bold text-[#0F2942]">{card.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{card.desc}</p>
              </div>
              <div className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-[#0284C7] group-hover:gap-2.5 transition-all">
                {card.cta}
                <ArrowRight className="h-4 w-4" />
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* 3. Top 3 Candidates Ready to Interview */}
      <section className="rounded-lg border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-200 pb-4">
          <div>
            <h2 className="text-lg font-bold text-[#0F2942]">Top Candidates Ready for Interview</h2>
            <p className="mt-0.5 text-sm text-slate-600">
              Jump straight into the Live Interview Copilot for our highest-ranked BCBAs.
            </p>
          </div>
          <Link href="/sourcing" className="text-sm font-semibold text-[#0284C7] hover:underline">
            View all {candidates.length} candidates →
          </Link>
        </div>

        <div className="mt-4 divide-y divide-slate-100">
          {candidates.slice(0, 3).map((c) => (
            <div
              key={c.id}
              className="flex flex-col justify-between gap-3 py-4 sm:flex-row sm:items-center"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-base font-bold text-[#0F2942]">
                    {c.firstName} {c.lastName}
                  </span>
                  <span className="text-xs text-slate-600">{c.credentials}</span>
                  {c.riLba && c.maLaba && (
                    <span className="rounded border border-amber-300 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-900">
                      Dual RI + MA
                    </span>
                  )}
                </div>
                <div className="mt-0.5 text-sm text-slate-600">
                  {c.city}, {c.state} ({c.estimatedDriveMiles} mi radius) • {c.employmentPreference}{" "}
                  {c.expectedComp}
                </div>
              </div>

              <div className="flex items-center gap-4">
                <div className="text-right">
                  <div className="text-xs text-slate-500">Match Score</div>
                  <div className="font-mono text-lg font-bold text-[#0F2942]">
                    {c.score.overallScore}/100
                  </div>
                </div>
                <Link
                  href={`/interviews/${c.id}`}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#0F2942] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0284C7]"
                >
                  Start Interview
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
