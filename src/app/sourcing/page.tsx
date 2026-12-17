"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  ArrowUpDown,
  BadgeCheck,
  CheckCircle2,
  Eye,
  Loader2,
  MapPin,
  Plus,
  Search,
  Sparkles,
  Upload,
} from "lucide-react";
import { ScoreBreakdownModal } from "@/components/ScoreBreakdownModal";
import { CandidateDetailDrawer } from "@/components/CandidateDetailDrawer";
import { useToast } from "@/components/ToastProvider";
import type { CandidateWithScore, NpiPractitioner, PipelineStage } from "@/lib/types";

const STAGES: PipelineStage[] = [
  "Sourced",
  "Contacted",
  "Questionnaire Completed",
  "Interviewing",
  "Offer",
];

const CORRIDOR_PRESETS = [
  { id: "providence", label: "Providence, RI", state: "RI" as const, city: "Providence" },
  { id: "boston", label: "Boston, MA", state: "MA" as const, city: "Boston" },
  { id: "worcester", label: "Worcester, MA", state: "MA" as const, city: "Worcester" },
  {
    id: "border",
    label: "RI/MA Border (Fall River / Pawtucket)",
    state: "MA" as const,
    city: "Fall River",
    dualBorder: true,
  },
];

const SAMPLE_CSV = `firstName,lastName,credentials,city,state,zip,phone,licenseNumber,source,employmentPreference,expectedComp
Elena,Ribeiro,"MS, BCBA, LBA",East Providence,RI,02914,(401) 555-0188,RI-LBA-0712,RIDOH Registry,Full-Time,"$91,000/yr"
Nathan,Gallagher,"MEd, BCBA, LABA",North Attleboro,MA,02760,(508) 555-0134,MA-LABA-4418,MA LABA Board,Full-Time,"$93,000/yr"
Tessa,Lindholm,"MS, BCBA",Cranston,RI,02910,(401) 555-0192,Pending,Indeed,Part-Time,"$68/hr"`;

export default function SourcingPage() {
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState<"registry" | "pipeline" | "import">("registry");

  // Pipeline state
  const [candidates, setCandidates] = useState<CandidateWithScore[]>([]);
  const [loadingPipeline, setLoadingPipeline] = useState(true);
  const [selectedForScore, setSelectedForScore] = useState<CandidateWithScore | null>(null);
  const [drawerCandidate, setDrawerCandidate] = useState<CandidateWithScore | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [stateFilter, setStateFilter] = useState<"ALL" | "RI" | "MA">("ALL");
  const [stageFilter, setStageFilter] = useState<"ALL" | PipelineStage>("ALL");
  const [maxRadius, setMaxRadius] = useState<"ALL" | "15" | "25" | "40">("ALL");
  const [sortDir, setSortDir] = useState<"desc" | "asc">("desc");

  // NPI Search state
  const [npiState, setNpiState] = useState<"RI" | "MA">("RI");
  const [npiCity, setNpiCity] = useState("");
  const [npiZip, setNpiZip] = useState("");
  const [activePreset, setActivePreset] = useState<string | null>(null);
  const [npiLoading, setNpiLoading] = useState(false);
  const [npiError, setNpiError] = useState<string | null>(null);
  const [npiResults, setNpiResults] = useState<NpiPractitioner[]>([]);
  const [npiQueryMeta, setNpiQueryMeta] = useState<string | null>(null);
  const [importingNpi, setImportingNpi] = useState<string | null>(null);

  // Enrichment & Upload state
  const [enrichingId, setEnrichingId] = useState<string | null>(null);
  const [uploadSource, setUploadSource] = useState("RIDOH Registry");
  const [uploading, setUploading] = useState(false);

  const fetchPipeline = useCallback(async () => {
    setLoadingPipeline(true);
    try {
      const res = await fetch("/api/candidates");
      const data = await res.json();
      const list: CandidateWithScore[] = data.candidates || [];
      setCandidates(list);
      setDrawerCandidate((prev) => (prev ? list.find((c) => c.id === prev.id) || null : null));
    } finally {
      setLoadingPipeline(false);
    }
  }, []);

  useEffect(() => {
    fetchPipeline();
  }, [fetchPipeline]);

  async function executeNpiSearch(opts: {
    state: "RI" | "MA";
    city?: string;
    zip?: string;
    dualBorder?: boolean;
    label?: string;
  }) {
    setNpiLoading(true);
    setNpiError(null);
    try {
      if (opts.dualBorder) {
        const [maRes, riRes] = await Promise.all([
          fetch("/api/npi-search?state=MA&city=Fall%20River&limit=12"),
          fetch("/api/npi-search?state=RI&city=Pawtucket&limit=12"),
        ]);
        const [maJson, riJson] = await Promise.all([maRes.json(), riRes.json()]);
        const combined: NpiPractitioner[] = [
          ...(maJson.practitioners || []),
          ...(riJson.practitioners || []),
        ];
        const deduped = Array.from(new Map(combined.map((p) => [p.npi, p])).values());
        setNpiResults(deduped);
        setNpiQueryMeta(
          `Found ${deduped.length} licensed Behavior Analysts across Fall River, MA and Pawtucket, RI`
        );
        return;
      }

      const params = new URLSearchParams({ state: opts.state, limit: "20" });
      if (opts.city?.trim()) params.set("city", opts.city.trim());
      if (opts.zip?.trim()) params.set("zip", opts.zip.trim());
      const res = await fetch(`/api/npi-search?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) {
        setNpiError(data.error || "Federal NPI Registry search failed");
        setNpiResults([]);
      } else {
        setNpiResults(data.practitioners || []);
        setNpiQueryMeta(
          `Found ${data.practitioners?.length ?? 0} licensed Behavior Analysts in ${
            opts.label || `${opts.state}${opts.city ? `, ${opts.city}` : ""}`
          }`
        );
      }
    } catch (err) {
      setNpiError(err instanceof Error ? err.message : "Network error");
    } finally {
      setNpiLoading(false);
    }
  }

  function handlePresetClick(preset: (typeof CORRIDOR_PRESETS)[number]) {
    setActivePreset(preset.id);
    setNpiState(preset.state);
    setNpiCity(preset.dualBorder ? "Fall River / Pawtucket" : preset.city);
    setNpiZip("");
    executeNpiSearch({
      state: preset.state,
      city: preset.city,
      dualBorder: preset.dualBorder,
      label: preset.label,
    });
  }

  async function handleNpiFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    setActivePreset(null);
    await executeNpiSearch({ state: npiState, city: npiCity, zip: npiZip });
  }

  async function handleImportPractitioner(p: NpiPractitioner) {
    setImportingNpi(p.npi);
    try {
      const res = await fetch("/api/candidates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          npi: p.npi,
          firstName: p.firstName,
          lastName: p.lastName,
          credentials: p.credentials,
          city: p.city,
          state: p.state === "MA" ? "MA" : "RI",
          zip: p.zip,
          phone: p.phone,
          licenseNumber: p.licenseNumber,
          taxonomy: p.taxonomy,
          source: "CMS NPPES",
          riLba: p.state === "RI",
          maLaba: p.state === "MA",
        }),
      });
      if (res.ok) {
        setNpiResults((prev) =>
          prev.map((item) => (item.npi === p.npi ? { ...item, alreadyImported: true } : item))
        );
        await fetchPipeline();
        toast({
          title: `Added ${p.firstName} ${p.lastName}`,
          description: `Saved to your Candidate Pipeline (${p.city}, ${p.state}).`,
          variant: "success",
        });
      }
    } finally {
      setImportingNpi(null);
    }
  }

  async function handleEnrichCandidate(id: string) {
    setEnrichingId(id);
    try {
      const res = await fetch(`/api/candidates/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "enrich" }),
      });
      if (res.ok) {
        const json = await res.json();
        await fetchPipeline();
        toast({
          title: "Licenses verified",
          description: `${json.candidate?.firstName} ${json.candidate?.lastName} verified against BACB and RI/MA state boards.`,
          variant: "success",
        });
      }
    } finally {
      setEnrichingId(null);
    }
  }

  async function handleStageChange(id: string, stage: PipelineStage) {
    setCandidates((prev) => prev.map((c) => (c.id === id ? { ...c, stage } : c)));
    await fetch(`/api/candidates/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ stage }),
    });
    toast({ title: "Stage updated", description: `Moved candidate to ${stage}.`, variant: "info" });
  }

  function parseCsvText(csv: string): Record<string, string>[] {
    const lines = csv
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) return [];
    const headers = splitCsvLine(lines[0]);
    return lines.slice(1).map((line) => {
      const cols = splitCsvLine(line);
      const obj: Record<string, string> = {};
      headers.forEach((h, i) => {
        obj[h.trim()] = (cols[i] || "").trim();
      });
      return obj;
    });
  }

  function splitCsvLine(line: string): string[] {
    const out: string[] = [];
    let current = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') inQuotes = !inQuotes;
      else if (ch === "," && !inQuotes) {
        out.push(current);
        current = "";
      } else {
        current += ch;
      }
    }
    out.push(current);
    return out;
  }

  async function importStructuredList(records: Record<string, unknown>[], sourceLabel: string) {
    setUploading(true);
    try {
      const res = await fetch("/api/candidates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ candidates: records, source: sourceLabel }),
      });
      const data = await res.json();
      if (res.ok) {
        await fetchPipeline();
        setActiveTab("pipeline");
        toast({
          title: `Imported ${data.imported} BCBAs`,
          description: `Added from ${sourceLabel} (${data.deduplicated} duplicates skipped).`,
          variant: "success",
        });
      }
    } finally {
      setUploading(false);
    }
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    let records: Record<string, unknown>[] = [];
    if (file.name.toLowerCase().endsWith(".json")) {
      const parsed = JSON.parse(text);
      records = Array.isArray(parsed) ? parsed : parsed.candidates || [];
    } else {
      records = parseCsvText(text);
    }
    await importStructuredList(records, uploadSource);
    e.target.value = "";
  }

  const filteredCandidates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return candidates
      .filter((c) => {
        if (stateFilter !== "ALL" && c.state !== stateFilter) return false;
        if (stageFilter !== "ALL" && c.stage !== stageFilter) return false;
        if (maxRadius !== "ALL" && c.estimatedDriveMiles > Number(maxRadius)) return false;
        if (!q) return true;
        return (
          `${c.firstName} ${c.lastName}`.toLowerCase().includes(q) ||
          c.city.toLowerCase().includes(q) ||
          (c.npi || "").includes(q) ||
          c.licenseNumber.toLowerCase().includes(q)
        );
      })
      .sort((a, b) =>
        sortDir === "desc"
          ? b.score.overallScore - a.score.overallScore
          : a.score.overallScore - b.score.overallScore
      );
  }, [candidates, searchQuery, stateFilter, stageFilter, maxRadius, sortDir]);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Clean Page Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="font-mono text-xs font-semibold uppercase tracking-wider text-[#0284C7]">
            Step 1 of 4
          </div>
          <h1 className="mt-1 text-2xl font-bold text-[#0F2942]">Find Licensed RI &amp; MA BCBAs</h1>
          <p className="mt-1 text-sm text-slate-600">
            Pull Behavior Analysts directly from the public federal NPI registry to avoid
            $15,000–$25,000 staffing agency fees.
          </p>
        </div>
        <Link
          href="/benchmarks"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-[#0F2942] hover:border-[#0284C7] hover:text-[#0284C7]"
        >
          Next: ROI &amp; Scoring
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      {/* Focused 3-Tab Switcher */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
        {[
          { id: "registry" as const, label: "Search Live RI/MA Registry" },
          { id: "pipeline" as const, label: `Candidate Pipeline (${candidates.length})` },
          { id: "import" as const, label: "Import CSV / List" },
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

      {/* TAB 1: SEARCH LIVE RI/MA REGISTRY */}
      {activeTab === "registry" && (
        <section className="rounded-lg border border-slate-200 bg-white p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-[#0F2942]">
                Live Federal NPI Registry Search
              </h2>
              <p className="mt-0.5 text-sm text-slate-600">
                Click a city below to pull real, active Behavior Analysts from{" "}
                <code className="text-xs text-[#0284C7]">npiregistry.cms.hhs.gov</code>.
              </p>
            </div>
            <span className="rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800">
              Live Public API
            </span>
          </div>

          {/* 4 Instant One-Click Presets */}
          <div className="mt-5 flex flex-wrap gap-2">
            {CORRIDOR_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                disabled={npiLoading}
                onClick={() => handlePresetClick(preset)}
                className={`inline-flex items-center gap-1.5 rounded-md border px-3.5 py-2 text-sm font-semibold transition ${
                  activePreset === preset.id
                    ? "border-[#0284C7] bg-sky-50 text-[#0F2942]"
                    : "border-slate-300 bg-white text-[#0F2942] hover:border-[#0284C7] hover:bg-slate-50"
                }`}
              >
                <MapPin className="h-4 w-4 text-[#0284C7]" />
                {preset.label}
              </button>
            ))}
          </div>

          {/* Custom Search Form */}
          <form
            onSubmit={handleNpiFormSubmit}
            className="mt-5 grid grid-cols-1 gap-3 border-t border-slate-100 pt-5 sm:grid-cols-4"
          >
            <div>
              <label className="block text-xs font-semibold text-slate-700">State</label>
              <select
                value={npiState}
                onChange={(e) => setNpiState(e.target.value as "RI" | "MA")}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="RI">Rhode Island (RI)</option>
                <option value="MA">Massachusetts (MA)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">City</label>
              <input
                type="text"
                value={npiCity}
                onChange={(e) => setNpiCity(e.target.value)}
                placeholder={npiState === "RI" ? "Providence" : "Boston"}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">ZIP</label>
              <input
                type="text"
                value={npiZip}
                onChange={(e) => setNpiZip(e.target.value)}
                placeholder="Optional"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex items-end">
              <button
                type="submit"
                disabled={npiLoading}
                className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-[#0284C7] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0F2942] disabled:opacity-60"
              >
                {npiLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Search className="h-4 w-4" />
                )}
                Search Registry
              </button>
            </div>
          </form>

          {npiError && (
            <div className="mt-4 rounded-md border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800">
              {npiError}
            </div>
          )}

          {npiLoading && (
            <div className="mt-5 flex items-center gap-2 text-sm font-medium text-[#0284C7]">
              <Loader2 className="h-4 w-4 animate-spin" />
              Fetching live Behavior Analysts from the federal NPI registry...
            </div>
          )}

          {!npiLoading && npiQueryMeta && (
            <div className="mt-5 flex items-center justify-between text-sm font-semibold text-[#0F2942]">
              <span>{npiQueryMeta}</span>
              <button
                type="button"
                onClick={() => setActiveTab("pipeline")}
                className="text-xs font-semibold text-[#0284C7] hover:underline"
              >
                View Candidate Pipeline ({candidates.length}) →
              </button>
            </div>
          )}

          {!npiLoading && npiResults.length > 0 && (
            <div className="mt-3 max-h-96 overflow-y-auto rounded-md border border-slate-200">
              <table className="w-full text-left text-sm">
                <thead className="sticky top-0 bg-slate-50 text-xs font-semibold uppercase text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5">Practitioner</th>
                    <th className="px-4 py-2.5">NPI #</th>
                    <th className="px-4 py-2.5">City &amp; Phone</th>
                    <th className="px-4 py-2.5 text-right">Pipeline</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {npiResults.map((p) => (
                    <tr key={p.npi} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-[#0F2942]">
                          {p.firstName} {p.lastName}
                        </div>
                        <div className="text-xs text-slate-600">{p.credentials}</div>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-700">{p.npi}</td>
                      <td className="px-4 py-3">
                        <div className="text-slate-800">
                          {p.city}, {p.state} {p.zip}
                        </div>
                        <div className="text-xs text-slate-600">{p.phone}</div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {p.alreadyImported ? (
                          <span className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Added
                          </span>
                        ) : (
                          <button
                            onClick={() => handleImportPractitioner(p)}
                            disabled={importingNpi === p.npi}
                            className="inline-flex items-center gap-1 rounded-md bg-[#0F2942] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0284C7] disabled:opacity-50"
                          >
                            {importingNpi === p.npi ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Plus className="h-3.5 w-3.5" />
                            )}
                            Add to Pipeline
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* TAB 2: CANDIDATE PIPELINE */}
      {activeTab === "pipeline" && (
        <section className="rounded-lg border border-slate-200 bg-white p-6">
          <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-4 lg:flex-row lg:items-center">
            <div>
              <h2 className="text-lg font-bold text-[#0F2942]">
                Candidate Pipeline ({filteredCandidates.length})
              </h2>
              <p className="mt-0.5 text-sm text-slate-600">
                Click any name to inspect license verification and RI/MA payer readiness.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search name or city..."
                  className="rounded-md border border-slate-300 py-1.5 pl-8 pr-3 text-sm"
                />
              </div>

              <select
                value={stateFilter}
                onChange={(e) => setStateFilter(e.target.value as "ALL" | "RI" | "MA")}
                className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
              >
                <option value="ALL">RI &amp; MA</option>
                <option value="RI">Rhode Island</option>
                <option value="MA">Massachusetts</option>
              </select>

              <select
                value={maxRadius}
                onChange={(e) => setMaxRadius(e.target.value as "ALL" | "15" | "25" | "40")}
                className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
              >
                <option value="ALL">Any commute</option>
                <option value="15">&le;15 miles</option>
                <option value="25">&le;25 miles</option>
                <option value="40">&le;40 miles</option>
              </select>

              <select
                value={stageFilter}
                onChange={(e) => setStageFilter(e.target.value as "ALL" | PipelineStage)}
                className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
              >
                <option value="ALL">All stages</option>
                {STAGES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>

              <button
                onClick={() => setSortDir((d) => (d === "desc" ? "asc" : "desc"))}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <ArrowUpDown className="h-3.5 w-3.5" />
                Score
              </button>
            </div>
          </div>

          <div className="mt-4 overflow-x-auto">
            {loadingPipeline ? (
              <div className="py-10 text-center text-sm text-slate-500">Loading pipeline...</div>
            ) : (
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold uppercase text-slate-600">
                    <th className="pb-3 pr-3">Candidate</th>
                    <th className="pb-3 pr-3">Licensure</th>
                    <th className="pb-3 pr-3">Territory</th>
                    <th className="pb-3 pr-3">Stage</th>
                    <th className="pb-3 pr-3">Match Score</th>
                    <th className="pb-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredCandidates.map((c) => {
                    const isDual = c.riLba && c.maLaba;
                    return (
                      <tr key={c.id} className="hover:bg-slate-50">
                        <td className="py-3.5 pr-3">
                          <button
                            type="button"
                            onClick={() => setDrawerCandidate(c)}
                            className="text-left group"
                          >
                            <div className="font-semibold text-[#0F2942] group-hover:text-[#0284C7] group-hover:underline">
                              {c.firstName} {c.lastName}
                            </div>
                            <div className="text-xs text-slate-600">{c.credentials}</div>
                          </button>
                        </td>

                        <td className="py-3.5 pr-3">
                          {isDual ? (
                            <span className="inline-block rounded border border-amber-300 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-900">
                              Dual RI + MA
                            </span>
                          ) : (
                            <span className="inline-block rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-700">
                              {c.riLba ? "RI LBA" : "MA LABA"}
                            </span>
                          )}
                        </td>

                        <td className="py-3.5 pr-3">
                          <div className="text-slate-800">
                            {c.city}, {c.state}
                          </div>
                          <div className="text-xs text-slate-600">{c.estimatedDriveMiles} mi radius</div>
                        </td>

                        <td className="py-3.5 pr-3">
                          <select
                            value={c.stage}
                            onChange={(e) => handleStageChange(c.id, e.target.value as PipelineStage)}
                            className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-800"
                          >
                            {STAGES.map((s) => (
                              <option key={s} value={s}>
                                {s}
                              </option>
                            ))}
                          </select>
                        </td>

                        <td className="py-3.5 pr-3">
                          <button
                            onClick={() => setSelectedForScore(c)}
                            className="rounded border border-slate-300 bg-slate-50 px-2.5 py-1 font-mono text-xs font-bold text-[#0F2942] hover:border-[#0284C7] hover:text-[#0284C7]"
                          >
                            {c.score.overallScore}/100
                          </button>
                        </td>

                        <td className="py-3.5 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => setDrawerCandidate(c)}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0F2942] hover:bg-slate-50"
                            >
                              <Eye className="h-3.5 w-3.5 text-[#0284C7]" />
                              Licenses
                            </button>
                            <button
                              onClick={() => handleEnrichCandidate(c.id)}
                              disabled={enrichingId === c.id}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              {enrichingId === c.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <BadgeCheck className="h-3.5 w-3.5 text-emerald-600" />
                              )}
                              {c.enriched ? "Verified" : "Verify"}
                            </button>
                            <Link
                              href={`/interviews/${c.id}`}
                              className="rounded-md bg-[#0F2942] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0284C7]"
                            >
                              Interview
                            </Link>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </section>
      )}

      {/* TAB 3: IMPORT CSV / LIST */}
      {activeTab === "import" && (
        <section className="max-w-xl rounded-lg border border-slate-200 bg-white p-6">
          <h2 className="text-lg font-bold text-[#0F2942]">Import License or Job Board List</h2>
          <p className="mt-1 text-sm text-slate-600">
            Upload a CSV or JSON export from RIDOH, the MA LABA board, Indeed, or LinkedIn.
            Duplicates are skipped automatically.
          </p>

          <div className="mt-5 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Source</label>
              <select
                value={uploadSource}
                onChange={(e) => setUploadSource(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="RIDOH Registry">RIDOH LBA License Export</option>
                <option value="MA LABA Board">MA LABA Board Export</option>
                <option value="Indeed">Indeed Resume Export</option>
                <option value="LinkedIn">LinkedIn Recruiter Export</option>
              </select>
            </div>

            <label className="flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center hover:border-[#0284C7]">
              <Upload className="h-6 w-6 text-slate-500" />
              <span className="mt-2 text-sm font-semibold text-[#0F2942]">
                Choose CSV or JSON file
              </span>
              <input
                type="file"
                accept=".csv,.json"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>

            <button
              type="button"
              disabled={uploading}
              onClick={() => importStructuredList(parseCsvText(SAMPLE_CSV), uploadSource)}
              className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-[#0F2942] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0284C7] disabled:opacity-60"
            >
              {uploading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              Load Sample RI/MA License CSV (3 BCBAs)
            </button>
          </div>
        </section>
      )}

      <CandidateDetailDrawer
        candidate={drawerCandidate}
        onClose={() => setDrawerCandidate(null)}
        onOpenScoreModal={(c) => setSelectedForScore(c)}
        onEnrich={handleEnrichCandidate}
      />

      <ScoreBreakdownModal
        candidate={selectedForScore}
        onClose={() => setSelectedForScore(null)}
      />
    </div>
  );
}
