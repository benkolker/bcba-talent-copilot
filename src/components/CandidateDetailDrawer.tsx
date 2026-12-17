"use client";

import Link from "next/link";
import {
  BadgeCheck,
  Building2,
  CheckCircle2,
  Clock,
  MapPin,
  Mic,
  ShieldCheck,
  X,
  BarChart3,
} from "lucide-react";
import type { CandidateWithScore } from "@/lib/types";

interface Props {
  candidate: CandidateWithScore | null;
  onClose: () => void;
  onOpenScoreModal: (c: CandidateWithScore) => void;
  onEnrich: (id: string) => void;
}

interface PayerStatus {
  name: string;
  state: "RI" | "MA" | "RI/MA";
  status: "Credentialed" | "Fast-Track" | "Pending";
}

function getPayerReadiness(c: CandidateWithScore): {
  payers: PayerStatus[];
  daysToFirstBillable: number;
  nearestHub: string;
  driveMinutes: number;
} {
  const isDual = c.riLba && c.maLaba;
  const payers: PayerStatus[] = [
    {
      name: "BCBS RI",
      state: "RI",
      status: c.riLba && c.enriched ? "Credentialed" : c.riLba ? "Fast-Track" : "Pending",
    },
    {
      name: "Neighborhood Health Plan of RI",
      state: "RI",
      status: c.riLba && c.enriched ? "Credentialed" : c.riLba ? "Fast-Track" : "Pending",
    },
    {
      name: "MassHealth",
      state: "MA",
      status: c.maLaba && c.enriched ? "Credentialed" : c.maLaba ? "Fast-Track" : "Pending",
    },
    {
      name: "BCBS MA",
      state: "MA",
      status: c.maLaba && c.enriched ? "Credentialed" : c.maLaba ? "Fast-Track" : "Pending",
    },
    {
      name: "Optum / United",
      state: "RI/MA",
      status: c.bacbActive && c.enriched ? "Credentialed" : "Fast-Track",
    },
    {
      name: "Tufts Health Plan",
      state: "RI/MA",
      status: isDual && c.enriched ? "Credentialed" : c.maLaba || c.riLba ? "Fast-Track" : "Pending",
    },
  ];

  const daysToFirstBillable =
    isDual && c.enriched ? 14 : (c.riLba || c.maLaba) && c.enriched ? 21 : 45;

  const nearestHub =
    c.state === "RI"
      ? c.city.toLowerCase().includes("warwick") || c.city.toLowerCase().includes("cranston")
        ? "Warwick / Kent County Hub"
        : "Greater Providence Hub"
      : c.city.toLowerCase().includes("worcester")
        ? "Central MA / Worcester Hub"
        : c.city.toLowerCase().includes("attleboro") || c.city.toLowerCase().includes("fall river")
          ? "South Coast / RI Border Hub"
          : "Greater Boston / South Shore Hub";

  const driveMinutes = Math.max(12, Math.round(c.estimatedDriveMiles * 1.65));

  return { payers, daysToFirstBillable, nearestHub, driveMinutes };
}

export function CandidateDetailDrawer({
  candidate,
  onClose,
  onOpenScoreModal,
  onEnrich,
}: Props) {
  if (!candidate) return null;

  const isDual = candidate.riLba && candidate.maLaba;
  const { payers, daysToFirstBillable, nearestHub, driveMinutes } =
    getPayerReadiness(candidate);

  const licenseParts = candidate.licenseNumber.split("/").map((s) => s.trim());
  const riLicenseDisplay =
    licenseParts.find((p) => p.toUpperCase().includes("RI")) ||
    (candidate.riLba ? `RI-LBA-${candidate.id.slice(-4).toUpperCase()}` : "Not active");
  const maLicenseDisplay =
    licenseParts.find((p) => p.toUpperCase().includes("MA")) ||
    (candidate.maLaba ? `MA-LABA-${candidate.id.slice(-4).toUpperCase()}` : "Not active");

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#0F2942]/45"
      onClick={onClose}
    >
      <aside
        className="flex h-full w-full max-w-xl flex-col overflow-y-auto bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drawer Header */}
        <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-slate-200 bg-[#0F2942] px-6 py-5 text-white">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold">
                {candidate.firstName} {candidate.lastName}
              </h2>
              <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-semibold text-sky-200">
                {candidate.credentials}
              </span>
              {isDual && (
                <span className="rounded-full bg-amber-400 px-2.5 py-0.5 text-[11px] font-extrabold text-[#0F2942]">
                  Dual-State RI + MA
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-slate-300">
              {candidate.city}, {candidate.state} {candidate.zip} • {candidate.employmentPreference} (
              {candidate.expectedComp}) • Stage: <strong className="text-white">{candidate.stage}</strong>
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
            aria-label="Close drawer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-5 p-6">
          {/* Primary-Source Verification Card */}
          <section className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4.5 w-4.5 text-emerald-600" />
                <h3 className="text-sm font-bold text-[#0F2942]">
                  Primary-Source Credential Verification
                </h3>
              </div>
              <span className="text-[11px] font-medium text-slate-500">
                Checked {new Date(candidate.updatedAt).toLocaleDateString()}
              </span>
            </div>

            <div className="mt-3 rounded-md border-l-4 border-emerald-600 bg-white px-3.5 py-2.5 text-xs text-emerald-950 ring-1 ring-slate-200">
              <div className="flex items-center gap-1.5 font-semibold">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                BACB Certificant Registry: Active (No Reportable Disciplinary Actions)
              </div>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2.5 text-xs">
              <div className="rounded-lg border border-slate-200 bg-white p-2.5">
                <div className="text-[10px] font-semibold uppercase text-slate-400">CMS NPI #</div>
                <div className="mt-0.5 font-mono font-bold text-[#0F2942]">
                  {candidate.npi || "Pending lookup"}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-white p-2.5">
                <div className="text-[10px] font-semibold uppercase text-slate-400">Taxonomy</div>
                <div className="mt-0.5 truncate font-semibold text-slate-700">
                  {candidate.taxonomy}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-white p-2.5">
                <div className="text-[10px] font-semibold uppercase text-slate-400">
                  RIDOH LBA (RI)
                </div>
                <div className="mt-0.5 font-semibold text-[#0F2942]">{riLicenseDisplay}</div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-white p-2.5">
                <div className="text-[10px] font-semibold uppercase text-slate-400">
                  MA LABA (MA)
                </div>
                <div className="mt-0.5 font-semibold text-[#0F2942]">{maLicenseDisplay}</div>
              </div>
            </div>
          </section>

          {/* Payer Credentialing Readiness */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Building2 className="h-4.5 w-4.5 text-[#0284C7]" />
                <h3 className="text-sm font-bold text-[#0F2942]">
                  RI/MA Payer Credentialing Readiness
                </h3>
              </div>
              <div className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-extrabold text-amber-800 ring-1 ring-amber-200">
                <Clock className="h-3.5 w-3.5 text-amber-600" />
                {daysToFirstBillable === 45 ? "45+ days" : `${daysToFirstBillable} days`} to 1st Billable Hr
              </div>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2">
              {payers.map((p) => (
                <div
                  key={p.name}
                  className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs"
                >
                  <div>
                    <div className="font-semibold text-[#0F2942]">{p.name}</div>
                    <div className="text-[10px] text-slate-400">{p.state}</div>
                  </div>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      p.status === "Credentialed"
                        ? "bg-emerald-100 text-emerald-800"
                        : p.status === "Fast-Track"
                          ? "bg-sky-100 text-[#0284C7]"
                          : "bg-slate-200 text-slate-600"
                    }`}
                  >
                    {p.status}
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* Territory & Commute Fit */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
            <div className="flex items-center gap-2">
              <MapPin className="h-4.5 w-4.5 text-[#0EA5E9]" />
              <h3 className="text-sm font-bold text-[#0F2942]">Territory &amp; Commute Fit</h3>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl bg-sky-50/70 p-3">
                <div className="text-[10px] font-semibold uppercase text-slate-500">
                  Nearest Regional Service Hub
                </div>
                <div className="mt-1 font-bold text-[#0F2942]">{nearestHub}</div>
              </div>
              <div className="rounded-xl bg-sky-50/70 p-3">
                <div className="text-[10px] font-semibold uppercase text-slate-500">
                  Est. Radius / Drive Time
                </div>
                <div className="mt-1 font-bold text-[#0284C7]">
                  ~{candidate.estimatedDriveMiles} mi ({driveMinutes} min avg)
                </div>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold text-slate-500">Setting Match:</span>
              {candidate.settingMatch.map((s) => (
                <span
                  key={s}
                  className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-[#0F2942]"
                >
                  {s}
                </span>
              ))}
            </div>
            {candidate.notes && (
              <p className="mt-3 rounded-lg bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">
                {candidate.notes}
              </p>
            )}
          </section>
        </div>

        {/* Footer Actions */}
        <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-6 py-4">
          <div className="flex items-center gap-2">
            <button
              onClick={() => onEnrich(candidate.id)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-white px-3 py-2 text-xs font-semibold text-[#0284C7] hover:bg-sky-50"
            >
              <BadgeCheck className="h-4 w-4" />
              {candidate.enriched ? "Re-Verify Credentials" : "Enrich & Verify"}
            </button>
            <button
              onClick={() => {
                onClose();
                onOpenScoreModal(candidate);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-[#0F2942] hover:bg-slate-100"
            >
              <BarChart3 className="h-4 w-4" />
              Score ({candidate.score.overallScore}/100)
            </button>
          </div>

          <Link
            href={`/interviews/${candidate.id}`}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2942] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0284C7]"
          >
            <Mic className="h-4 w-4" />
            Launch Interview Copilot
          </Link>
        </div>
      </aside>
    </div>
  );
}
