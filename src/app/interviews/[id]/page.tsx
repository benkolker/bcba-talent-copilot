"use client";

import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Edit3,
  FileText,
  Gauge,
  Loader2,
  Mic,
  MicOff,
  Pause,
  Play,
  Printer,
  Radio,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Wand2,
} from "lucide-react";
import { useToast } from "@/components/ToastProvider";
import type {
  CandidateWithScore,
  InterviewRecord,
  RubricCategoryKey,
} from "@/lib/types";

const SIMULATED_TURNS: string[] = [
  "Interviewer: Thanks for joining us today! To kick off, walk me through a complex FBA and BIP you led where your initial hypothesis didn't hold.",
  "Candidate: I recently supported an 8-year-old school-age learner with severe escape-maintained aggression during math blocks. After running ABC data and an IISCA, our graphed data revealed a dual function of escape plus adult attention. I pivoted to a trauma-informed, assent-based FCT protocol and trained both the caregiver and RBT — aggression dropped 78% in six weeks.",
  "Interviewer: That's impressive clinical depth. How do you approach RBT supervision and keeping treatment fidelity high?",
  "Candidate: I've supervised 11 RBTs and maintained around 90% supervisee retention. I use Behavioral Skills Training (BST) live in session, run weekly IOA fidelity checks above 90%, and pair corrective feedback with positive reinforcement so RBTs feel supported rather than policed.",
  "Interviewer: You're already dual-licensed in RI and MA. How do you feel about balancing center, home, and school sessions across our border corridor?",
  "Candidate: Holding both my RI LBA and MA LABA licenses is a huge plus—I love collaborating across school-age, early learner, and teen caseloads. Candidly, though, I left my last agency because 45-minute home-visit commutes caused real windshield burnout. I really need a tightly clustered hybrid radius under 15 miles.",
  "Interviewer: Totally fair — territory clustering is a core priority here. How do our comp bands ($80k–$100k FT + $10k sign-on) and 8 a.m.–7 p.m. flexibility align with what you're looking for?",
  "Candidate: Full-Time around $92,000/yr with 26–28 billable hrs/wk and peak 3–6:30 p.m. after-school coverage works great for me. My main question is around caseload caps and administrative support—who handles insurance authorizations and intake paperwork so I can stay focused on clinical care long-term?",
];

const FULL_SAMPLE_TRANSCRIPT = SIMULATED_TURNS.join("\n\n");

interface SpeechRecognitionEventLike {
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      [index: number]: { transcript: string };
    };
  };
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export default function InterviewCopilotPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { toast } = useToast();
  const candidateId = params.id;

  const [allCandidates, setAllCandidates] = useState<CandidateWithScore[]>([]);
  const [candidate, setCandidate] = useState<CandidateWithScore | null>(null);
  const [interview, setInterview] = useState<InterviewRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"prep" | "live" | "scorecard">("live");

  // Prep state
  const [regeneratingPrep, setRegeneratingPrep] = useState(false);

  // Live mode & Simulated Stream state
  const [transcript, setTranscript] = useState("");
  const [autoGrade, setAutoGrade] = useState(true);
  const [gradingLive, setGradingLive] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [speechError, setSpeechError] = useState<string | null>(null);

  const [simPlaying, setSimPlaying] = useState(false);
  const [simSpeed, setSimSpeed] = useState<1 | 2>(1);
  const [simTurnIndex, setSimTurnIndex] = useState(0);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const transcriptBoxRef = useRef<HTMLTextAreaElement | null>(null);

  // Scorecard & Override state
  const [generatingScorecard, setGeneratingScorecard] = useState(false);
  const [overrideEditor, setOverrideEditor] = useState<{
    category: RubricCategoryKey;
    originalScore: number;
    newScore: number;
    reason: string;
  } | null>(null);
  const [overrideError, setOverrideError] = useState<string | null>(null);
  const [savingOverride, setSavingOverride] = useState(false);
  const [copiedMarkdown, setCopiedMarkdown] = useState(false);

  const loadInterview = useCallback(async () => {
    setLoading(true);
    try {
      const [listRes, intRes] = await Promise.all([
        fetch("/api/candidates"),
        fetch(`/api/interviews/${candidateId}`),
      ]);
      const listJson = await listRes.json();
      setAllCandidates(listJson.candidates || []);

      if (intRes.ok) {
        const intJson = await intRes.json();
        setCandidate(intJson.candidate);
        setInterview(intJson.interview);
        setTranscript(intJson.interview?.liveTranscript || "");
      } else {
        setCandidate(null);
      }
    } finally {
      setLoading(false);
    }
  }, [candidateId]);

  useEffect(() => {
    loadInterview();
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [loadInterview]);

  const runLiveGrade = useCallback(
    async (textToGrade: string) => {
      if (!textToGrade.trim()) return;
      setGradingLive(true);
      try {
        const res = await fetch(`/api/interviews/${candidateId}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "grade_live", transcript: textToGrade }),
        });
        if (res.ok) {
          const json = await res.json();
          setInterview(json.interview);
        }
      } finally {
        setGradingLive(false);
      }
    },
    [candidateId]
  );

  // Simulated Live Interview Stream Effect
  useEffect(() => {
    if (!simPlaying) return;
    if (simTurnIndex >= SIMULATED_TURNS.length) {
      setSimPlaying(false);
      toast({
        title: "Simulated Live Interview Complete",
        description: "All 8 turns streamed & graded. Ready to generate Partner Decision Memo.",
        variant: "success",
      });
      return;
    }

    const delayMs = simSpeed === 2 ? 750 : 1500;
    const timer = setTimeout(() => {
      const nextCount = simTurnIndex + 1;
      const nextText = SIMULATED_TURNS.slice(0, nextCount).join("\n\n");
      setTranscript(nextText);
      setSimTurnIndex(nextCount);

      if (transcriptBoxRef.current) {
        transcriptBoxRef.current.scrollTop = transcriptBoxRef.current.scrollHeight;
      }

      // Trigger real-time HUD update on candidate turns (even counts: 2, 4, 6, 8)
      if (nextCount % 2 === 0 || nextCount === SIMULATED_TURNS.length) {
        runLiveGrade(nextText);
      }
    }, delayMs);

    return () => clearTimeout(timer);
  }, [simPlaying, simTurnIndex, simSpeed, runLiveGrade, toast]);

  function handleToggleSim() {
    if (simPlaying) {
      setSimPlaying(false);
      return;
    }
    if (simTurnIndex >= SIMULATED_TURNS.length) {
      setSimTurnIndex(0);
      setTranscript("");
    }
    setSimPlaying(true);
  }

  function handleResetSim() {
    setSimPlaying(false);
    setSimTurnIndex(0);
    setTranscript("");
  }

  function handleTranscriptChange(val: string) {
    setTranscript(val);
    if (autoGrade && val.trim().length > 25) {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(() => {
        runLiveGrade(val);
      }, 1200);
    }
  }

  function toggleDictation() {
    setSpeechError(null);
    if (isRecording) {
      recognitionRef.current?.stop();
      setIsRecording(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setSpeechError(
        "Web Speech API dictation is not supported in this browser (try Chrome/Edge), or click 'Simulate Live Interview'."
      );
      return;
    }

    const recognition = new SpeechRec();
    recognition.continuous = true;
    recognition.interimResults = false;
    recognition.lang = "en-US";

    recognition.onresult = (event) => {
      let appended = "";
      for (let i = 0; i < event.results.length; i++) {
        if (event.results[i].isFinal) {
          appended += event.results[i][0].transcript + " ";
        }
      }
      if (appended.trim()) {
        setTranscript((prev) => {
          const next = prev ? `${prev}\n${appended.trim()}` : appended.trim();
          if (autoGrade) {
            if (debounceRef.current) clearTimeout(debounceRef.current);
            debounceRef.current = setTimeout(() => runLiveGrade(next), 1200);
          }
          return next;
        });
      }
    };

    recognition.onerror = (ev) => {
      setSpeechError(`Microphone dictation notice: ${ev.error}`);
      setIsRecording(false);
    };

    recognition.onend = () => {
      setIsRecording(false);
    };

    recognitionRef.current = recognition;
    recognition.start();
    setIsRecording(true);
  }

  async function handleRegeneratePrep() {
    setRegeneratingPrep(true);
    try {
      const res = await fetch(`/api/interviews/${candidateId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "regenerate_prep" }),
      });
      if (res.ok) {
        const json = await res.json();
        setInterview(json.interview);
        toast({
          title: "Interview Guide Regenerated",
          description: `Refreshed 9 tailored RI/MA BCBA questions in ${
            json.mode === "live-ai" ? "Live AI" : "Demo Mode"
          }.`,
          variant: "success",
        });
      }
    } finally {
      setRegeneratingPrep(false);
    }
  }

  async function handleGenerateScorecard() {
    setSimPlaying(false);
    setGeneratingScorecard(true);
    try {
      const res = await fetch(`/api/interviews/${candidateId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "generate_scorecard", transcript }),
      });
      if (res.ok) {
        const json = await res.json();
        setInterview(json.interview);
        setActiveTab("scorecard");
        toast({
          title: "Partner Decision Memo Ready",
          description: `Overall Score: ${json.scorecard?.overallScore}/100 (${json.scorecard?.recommendation}).`,
          variant: "success",
        });
      }
    } finally {
      setGeneratingScorecard(false);
    }
  }

  async function handleSaveOverride() {
    if (!overrideEditor) return;
    if (!overrideEditor.reason.trim() || overrideEditor.reason.trim().length < 5) {
      setOverrideError("Please enter a brief rationale note (5+ chars) for EEOC audit logging.");
      return;
    }
    setOverrideError(null);
    setSavingOverride(true);
    try {
      const res = await fetch(`/api/interviews/${candidateId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "set_override",
          category: overrideEditor.category,
          originalScore: overrideEditor.originalScore,
          overriddenScore: overrideEditor.newScore,
          reason: overrideEditor.reason.trim(),
        }),
      });
      if (res.ok) {
        const json = await res.json();
        setInterview(json.interview);
        toast({
          title: "Recruiter Override Logged",
          description: `Logged ${overrideEditor.originalScore}/5 → ${overrideEditor.newScore}/5 in EEOC audit trail.`,
          variant: "info",
        });
        setOverrideEditor(null);
      }
    } finally {
      setSavingOverride(false);
    }
  }

  async function handleClearOverride(category: string) {
    const res = await fetch(`/api/interviews/${candidateId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "clear_override", category }),
    });
    if (res.ok) {
      const json = await res.json();
      setInterview(json.interview);
      toast({
        title: "Override Reverted",
        description: "Restored original rubric score.",
        variant: "info",
      });
    }
  }

  function buildPartnerMarkdown(): string {
    if (!candidate || !interview?.scorecard) return "";
    const sc = interview.scorecard;
    const rubricRows = (interview.liveRubric?.categories || [])
      .map((c) => {
        const ov = interview.overrides[c.category];
        return `- **${c.label}:** ${
          ov
            ? `${ov.overriddenScore}/5 (Recruiter Override from AI ${ov.originalScore}/5 — "${ov.reason}")`
            : `${c.score}/5`
        }`;
      })
      .join("\n");

    const riskRows = (sc.risksWithMitigations || sc.keyRisks.map((r) => ({ risk: r, mitigation: "Monitor during onboarding" })))
      .map((rm) => `- **Risk:** ${rm.risk}\n  - **Mitigation:** ${rm.mitigation}`)
      .join("\n");

    return `# BCBA Talent Copilot — Partner Hiring Decision Memo

**Candidate:** ${candidate.firstName} ${candidate.lastName} (${candidate.credentials})
**Location:** ${candidate.city}, ${candidate.state} (${candidate.commuteZone})
**Licensure:** ${
      candidate.riLba && candidate.maLaba
        ? "Dual-Licensed RI LBA + MA LABA"
        : candidate.riLba
          ? "RI LBA"
          : "MA LABA"
    } • BACB Active
**Decision:** ${sc.recommendation} | **Overall Score:** ${sc.overallScore}/100 | **Predicted 12-Mo Retention:** ${sc.predicted12MoRetentionPct}%
**Recommended Comp Package:** ${sc.recommendedCompPackage}

## Executive Summary
${sc.executiveSummary}

## 5-Pillar Rubric & EEOC Audit Trail
${rubricRows}

## Top Clinical & Operational Strengths
${sc.keyStrengths.map((s) => `- ${s}`).join("\n")}

## Key Risks & Mitigations
${riskRows}

## 30-60-90 Day Ramp & Credentialing Plan
${sc.onboardingPlan.map((p) => `- **${p.phase}:** ${p.focus}`).join("\n")}
`;
  }

  async function handleCopyMarkdown() {
    const md = buildPartnerMarkdown();
    if (!md) return;
    await navigator.clipboard.writeText(md);
    setCopiedMarkdown(true);
    toast({
      title: "Partner Memo Copied",
      description: "Markdown brief copied to clipboard — ready to paste into Slack, Notion, or email.",
      variant: "success",
    });
    setTimeout(() => setCopiedMarkdown(false), 2500);
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24 text-sm text-slate-500">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#0284C7]" />
        Loading Recruiter Interview Copilot...
      </div>
    );
  }

  if (!candidate || !interview) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
        <h2 className="text-lg font-bold text-[#0F2942]">Candidate not found</h2>
        <p className="mt-1 text-sm text-slate-500">
          Select a candidate from the Sourcing pipeline to launch the Interview Copilot.
        </p>
      </div>
    );
  }

  const simProgressPct = Math.round((simTurnIndex / SIMULATED_TURNS.length) * 100);
  const rubric = interview.liveRubric;
  const talkRatio = rubric?.talkRatio || { recruiterPct: 30, candidatePct: 70 };
  const greenFlags = rubric?.greenFlagCount ?? rubric?.detectedStrengths.length ?? 0;
  const riskSignals = rubric?.riskSignalCount ?? rubric?.detectedRedFlags.length ?? 0;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header & Candidate Switcher */}
      <div className="no-print flex flex-col justify-between gap-4 rounded-lg border border-slate-200 bg-white p-5 md:flex-row md:items-center">
        <div>
          <div className="font-mono text-xs font-semibold uppercase tracking-wider text-[#0284C7]">
            Step 4 of 4 • Interview Copilot
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold text-[#0F2942]">
              {candidate.firstName} {candidate.lastName}
            </h1>
            <span className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-semibold text-slate-700">
              {candidate.credentials}
            </span>
            {candidate.riLba && candidate.maLaba && (
              <span className="rounded border border-amber-300 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-900">
                Dual RI + MA
              </span>
            )}
            <span className="rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-mono text-xs font-semibold text-emerald-900">
              Fit {candidate.score.overallScore}/100
            </span>
          </div>
          <p className="mt-1.5 text-sm text-slate-600">
            {candidate.city}, {candidate.state} • {candidate.commuteZone} •{" "}
            {candidate.employmentPreference} ({candidate.expectedComp})
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label className="text-xs font-semibold text-slate-600">Candidate:</label>
          <select
            value={candidate.id}
            onChange={(e) => {
              setSimPlaying(false);
              router.push(`/interviews/${e.target.value}`);
            }}
            className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-[#0F2942] focus:border-[#0284C7] focus:outline-none"
          >
            {allCandidates.map((c) => (
              <option key={c.id} value={c.id}>
                {c.firstName} {c.lastName} ({c.state}, {c.score.overallScore}/100)
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* 3-Stage Tabs */}
      <div className="no-print flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
        {[
          { id: "prep" as const, label: "1. Prep Questions", icon: BookOpen },
          { id: "live" as const, label: "2. Live Interview", icon: Mic },
          { id: "scorecard" as const, label: "3. Partner Decision Memo", icon: FileText },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-md px-4 py-2 text-sm font-semibold transition ${
                active
                  ? "bg-[#0F2942] text-white"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <Icon className={`h-4 w-4 ${active ? "text-sky-300" : "text-slate-500"}`} />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: PRE-INTERVIEW PREP */}
      {activeTab === "prep" && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#0F2942]">
                Tailored 5-Pillar Interview Guide ({interview.prepGuide.length} Questions)
              </h2>
              <p className="text-xs text-slate-500">
                Customized to {candidate.firstName}&apos;s licensure, {candidate.city} territory,
                and {candidate.rbtSupervisionExp}-RBT supervision background.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={handleRegeneratePrep}
                disabled={regeneratingPrep}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                {regeneratingPrep ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5" />
                )}
                Regenerate Guide
              </button>
              <button
                onClick={() => setActiveTab("live")}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0284C7] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#0F2942]"
              >
                <Mic className="h-3.5 w-3.5" />
                Open Live Coaching HUD →
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {interview.prepGuide.map((q, idx) => (
              <div
                key={q.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full bg-sky-50 px-2.5 py-0.5 text-[11px] font-bold text-[#0284C7]">
                      {q.categoryLabel}
                    </span>
                    <span className="text-xs font-bold text-slate-400">Q{idx + 1}</span>
                  </div>
                  <p className="mt-2.5 text-sm font-bold leading-snug text-[#0F2942]">
                    {q.question}
                  </p>
                </div>

                <div className="mt-4 space-y-2.5 border-t border-slate-100 pt-3 text-xs">
                  <div className="rounded-lg bg-emerald-50/70 p-2.5 text-emerald-950">
                    <div className="font-bold text-emerald-800">What a Strong Answer Looks Like</div>
                    <p className="mt-0.5 leading-relaxed">{q.strongAnswer}</p>
                  </div>
                  <div className="rounded-lg bg-rose-50/70 p-2.5 text-rose-950">
                    <div className="font-bold text-rose-800">Red Flags to Watch For</div>
                    <p className="mt-0.5 leading-relaxed">{q.redFlags}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* TAB 2: LIVE ("ON-THE-SPOT") INTERVIEW COACHING HUD */}
      {activeTab === "live" && (
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left 5 cols: Simulated Live Stream + Dictation + Transcript */}
          <div className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs lg:col-span-5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-[#0F2942]">Live Transcript &amp; Audio</h2>
                <p className="text-xs text-slate-500">
                  Simulate a live RI/MA interview or dictate via Web Speech API.
                </p>
              </div>
              <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                <input
                  type="checkbox"
                  checked={autoGrade}
                  onChange={(e) => setAutoGrade(e.target.checked)}
                  className="rounded accent-[#0284C7]"
                />
                Auto-HUD
              </label>
            </div>

            {/* Simulated Live Interview Stream Control Bar */}
            <div className="mt-3 rounded-md border border-[#0F2942] bg-[#0F2942] p-3.5 text-white">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold">
                  <Radio
                    className={`h-4 w-4 ${simPlaying ? "text-amber-400 animate-pulse" : "text-sky-300"}`}
                  />
                  Simulate Live Interview
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleToggleSim}
                    className="inline-flex items-center gap-1 rounded-lg bg-amber-400 px-3 py-1 text-xs font-extrabold text-[#0F2942] hover:bg-amber-300"
                  >
                    {simPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                    {simPlaying ? "Pause" : simTurnIndex > 0 && simTurnIndex < SIMULATED_TURNS.length ? "Resume" : "Play Live"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSimSpeed((s) => (s === 1 ? 2 : 1))}
                    className="rounded-lg bg-white/15 px-2.5 py-1 text-xs font-bold text-white hover:bg-white/25"
                    title="Toggle stream playback speed"
                  >
                    {simSpeed}x
                  </button>
                  <button
                    type="button"
                    onClick={handleResetSim}
                    className="rounded-lg bg-white/10 p-1 text-slate-200 hover:bg-white/20"
                    title="Reset simulated transcript"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <div className="mt-2.5 flex items-center gap-2">
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/15">
                  <div
                    className="h-full rounded-full bg-amber-400 transition-all duration-500"
                    style={{ width: `${simProgressPct}%` }}
                  />
                </div>
                <span className="text-[10px] font-bold text-sky-200">
                  Turn {simTurnIndex}/{SIMULATED_TURNS.length}
                </span>
              </div>
            </div>

            {/* Secondary Controls */}
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={toggleDictation}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  isRecording
                    ? "bg-rose-600 text-white animate-pulse"
                    : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                {isRecording ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                {isRecording ? "Stop Mic" : "Mic Dictation"}
              </button>

              <button
                type="button"
                onClick={() => {
                  setSimPlaying(false);
                  setSimTurnIndex(SIMULATED_TURNS.length);
                  setTranscript(FULL_SAMPLE_TRANSCRIPT);
                  runLiveGrade(FULL_SAMPLE_TRANSCRIPT);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-[#0284C7] hover:bg-sky-100"
              >
                <Wand2 className="h-3.5 w-3.5" />
                Load Full Sample
              </button>
            </div>

            {speechError && (
              <div className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                {speechError}
              </div>
            )}

            <textarea
              ref={transcriptBoxRef}
              rows={15}
              value={transcript}
              onChange={(e) => handleTranscriptChange(e.target.value)}
              placeholder="Click 'Play Live' above to stream a nuanced RI/MA BCBA interview, or type/dictate notes here..."
              className="mt-3 flex-1 rounded-xl border border-slate-300 bg-slate-50/60 p-3.5 text-xs leading-relaxed text-slate-800 focus:border-[#0EA5E9] focus:bg-white focus:outline-none"
            />

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => runLiveGrade(transcript)}
                disabled={gradingLive || !transcript.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2942] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#0284C7] disabled:opacity-50"
              >
                {gradingLive ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                )}
                Grade Snapshot
              </button>

              <button
                type="button"
                onClick={handleGenerateScorecard}
                disabled={generatingScorecard || !transcript.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0284C7] px-4 py-2 text-xs font-bold text-white hover:bg-[#0F2942] disabled:opacity-50"
              >
                {generatingScorecard ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <FileText className="h-3.5 w-3.5" />
                )}
                Generate Partner Memo →
              </button>
            </div>
          </div>

          {/* Right 7 cols: Real-Time Live Coaching HUD */}
          <div className="space-y-4 lg:col-span-7">
            {/* Live Talk-Ratio & Signal Meter */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs sm:col-span-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 font-bold text-[#0F2942]">
                    <Gauge className="h-4 w-4 text-[#0284C7]" />
                    Live Talk-Ratio Meter
                  </span>
                  <span className="text-[11px] font-semibold text-slate-500">
                    Recruiter {talkRatio.recruiterPct}% • Candidate{" "}
                    <strong className="text-[#0284C7]">{talkRatio.candidatePct}%</strong>
                  </span>
                </div>
                <div className="mt-2 flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="bg-[#0F2942] transition-all duration-500"
                    style={{ width: `${talkRatio.recruiterPct}%` }}
                  />
                  <div
                    className="bg-[#0EA5E9] transition-all duration-500"
                    style={{ width: `${talkRatio.candidatePct}%` }}
                  />
                </div>
                <div className="mt-1 text-[10px] text-slate-400">
                  Target: 65–75% Candidate talk time for maximum clinical signal
                </div>
              </div>

              <div className="flex items-center justify-around rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs">
                <div className="text-center">
                  <div className="text-[10px] font-bold uppercase text-emerald-700">
                    Green Flags
                  </div>
                  <div className="mt-0.5 text-2xl font-extrabold text-emerald-600">
                    {greenFlags}
                  </div>
                </div>
                <div className="h-8 w-px bg-slate-200" />
                <div className="text-center">
                  <div className="text-[10px] font-bold uppercase text-rose-700">
                    Risk Signals
                  </div>
                  <div className="mt-0.5 text-2xl font-extrabold text-rose-600">
                    {riskSignals}
                  </div>
                </div>
              </div>
            </div>

            {/* Animated 5 Rubric Bars with Confidence % & Verbatim Evidence */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-[#0F2942]">
                  Live 5-Pillar Rubric Coaching HUD
                </h2>
                {gradingLive ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-0.5 text-[11px] font-bold text-[#0284C7]">
                    <Loader2 className="h-3 w-3 animate-spin" /> Analyzing turn...
                  </span>
                ) : rubric ? (
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                    Synced {new Date(rubric.gradedAt).toLocaleTimeString()}
                  </span>
                ) : null}
              </div>

              {!rubric ? (
                <div className="mt-4 rounded-xl border border-dashed border-slate-200 py-10 text-center text-xs text-slate-500">
                  Click <strong>&ldquo;Play Live&rdquo;</strong> in the Simulated Interview bar on
                  the left to watch the 5 rubric bars, verbatim quotes, and &ldquo;Ask Next&rdquo;
                  probes animate in real time.
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  {rubric.categories.map((cat) => {
                    const ov = interview.overrides[cat.category];
                    const effective = ov ? ov.overriddenScore : cat.score;
                    const barPct = Math.round((effective / 5) * 100);
                    const confPct =
                      cat.confidencePct ??
                      (cat.confidence === "High" ? 90 : cat.confidence === "Medium" ? 72 : 48);

                    return (
                      <div
                        key={cat.category}
                        className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[#0F2942]">{cat.label}</span>
                          <div className="flex items-center gap-2">
                            <span className="rounded bg-white px-2 py-0.5 text-[10px] font-bold text-slate-600 ring-1 ring-slate-200">
                              {confPct}% conf.
                            </span>
                            <span
                              className={`rounded-md px-2 py-0.5 text-xs font-extrabold ${
                                effective >= 4
                                  ? "bg-emerald-600 text-white"
                                  : effective === 3
                                    ? "bg-amber-500 text-white"
                                    : "bg-rose-600 text-white"
                              }`}
                            >
                              {effective}/5
                            </span>
                          </div>
                        </div>

                        <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                          <div
                            className={`h-full rounded-full transition-all duration-700 ${
                              effective >= 4
                                ? "bg-emerald-500"
                                : effective === 3
                                  ? "bg-amber-500"
                                  : "bg-rose-500"
                            }`}
                            style={{ width: `${barPct}%` }}
                          />
                        </div>

                        <p className="mt-2 text-[11px] text-slate-600">{cat.evidence}</p>
                        {cat.evidenceSnippet && (
                          <div className="mt-1.5 rounded-lg border-l-2 border-[#0EA5E9] bg-white px-2.5 py-1.5 text-[11px] italic text-slate-700">
                            &ldquo;{cat.evidenceSnippet}&rdquo;
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Dynamic "Ask Next" Tagged Probe Cards */}
            {rubric && (
              <div className="rounded-2xl border border-sky-200 bg-sky-50/50 p-5">
                <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#0F2942]">
                  <Sparkles className="h-4 w-4 text-amber-500" />
                  Dynamic &ldquo;Ask Next&rdquo; Coaching Probes
                </div>
                <div className="mt-3 space-y-2.5">
                  {(
                    rubric.taggedProbes ||
                    rubric.suggestedFollowUps.map((q) => ({
                      tag: "Dig Deeper" as const,
                      question: q,
                      reason: "Recommended follow-up based on live transcript.",
                    }))
                  ).map((probe, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs"
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
                            probe.tag === "Verify Red Flag"
                              ? "bg-rose-100 text-rose-800"
                              : probe.tag === "Close Candidate"
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-amber-100 text-amber-900"
                          }`}
                        >
                          {probe.tag}
                        </span>
                        <span className="text-[11px] text-slate-500">{probe.reason}</span>
                      </div>
                      <p className="mt-1.5 text-xs font-bold leading-snug text-[#0F2942]">
                        &ldquo;{probe.question}&rdquo;
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* TAB 3: EXECUTIVE PARTNER DECISION MEMO */}
      {activeTab === "scorecard" && (
        <section className="space-y-5">
          {!interview.scorecard ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
              <h2 className="text-base font-bold text-[#0F2942]">
                No Partner Decision Memo Generated Yet
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Run the Simulated Live Interview (or add live notes) and generate the executive
                1-page Partner Decision Memo.
              </p>
              <button
                onClick={handleGenerateScorecard}
                disabled={generatingScorecard}
                className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#0F2942] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#0284C7]"
              >
                {generatingScorecard ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4 text-amber-300" />
                )}
                Generate Partner Decision Memo
              </button>
            </div>
          ) : (
            <>
              {/* Export Action Bar */}
              <div className="no-print flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-slate-500">
                  Generated {new Date(interview.scorecard.generatedAt).toLocaleString()} • Mode:{" "}
                  <strong className="text-[#0F2942]">
                    {interview.scorecard.mode === "live-ai" ? "Live AI" : "Demo Mode"}
                  </strong>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={handleGenerateScorecard}
                    disabled={generatingScorecard}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Re-Generate
                  </button>
                  <button
                    onClick={handleCopyMarkdown}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-bold text-[#0284C7] hover:bg-sky-100"
                  >
                    {copiedMarkdown ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <ClipboardCopy className="h-3.5 w-3.5" />
                    )}
                    {copiedMarkdown ? "Copied Memo!" : "Copy Partner Memo (Markdown)"}
                  </button>
                  <button
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2942] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#0284C7]"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    Print / Save as PDF
                  </button>
                </div>
              </div>

              {/* 1-Page Executive Partner Decision Memo */}
              <div className="print-memo rounded-lg border border-slate-200 bg-white p-6">
                <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-5 md:flex-row md:items-center">
                  <div>
                    <div className="font-mono text-xs font-semibold uppercase tracking-wider text-[#0284C7]">
                      BCBA Talent Copilot • Executive Partner Decision Memo
                    </div>
                    <h2 className="mt-1 text-2xl font-bold text-[#0F2942]">
                      {candidate.firstName} {candidate.lastName}{" "}
                      <span className="font-sans text-base font-normal text-slate-600">
                        ({candidate.credentials})
                      </span>
                    </h2>
                    <div className="mt-1 text-sm text-slate-600">
                      {candidate.city}, {candidate.state} • {candidate.commuteZone} •{" "}
                      {candidate.riLba && candidate.maLaba
                        ? "Dual-Licensed RI LBA + MA LABA"
                        : candidate.riLba
                          ? "RI LBA"
                          : "MA LABA"}
                    </div>
                  </div>

                  <div className="flex items-center gap-4">
                    <div className="text-right">
                      <div className="text-xs font-medium text-slate-600">Overall Score</div>
                      <div className="font-mono text-3xl font-bold text-[#0F2942]">
                        {interview.scorecard.overallScore}
                        <span className="text-base font-normal text-slate-500">/100</span>
                      </div>
                    </div>
                    <span
                      className={`rounded-md px-4 py-2 text-sm font-bold uppercase tracking-wide ${
                        interview.scorecard.recommendation === "Strong Hire"
                          ? "bg-emerald-700 text-white"
                          : interview.scorecard.recommendation === "Hire"
                            ? "bg-[#0284C7] text-white"
                            : interview.scorecard.recommendation === "Hold"
                              ? "bg-amber-600 text-white"
                              : "bg-rose-700 text-white"
                      }`}
                    >
                      {interview.scorecard.recommendation}
                    </span>
                  </div>
                </div>

                {/* Key Executive Metrics Strip */}
                <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
                  <div className="rounded-md border border-slate-200 border-l-4 border-l-emerald-600 bg-white p-4">
                    <div className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                      Predicted 12-Month Retention
                    </div>
                    <div className="mt-1 font-mono text-2xl font-bold text-[#0F2942]">
                      {interview.scorecard.predicted12MoRetentionPct ?? 88}%
                    </div>
                    <div className="mt-0.5 text-xs text-slate-600">
                      {interview.scorecard.predictedTenureTier}
                    </div>
                  </div>

                  <div className="rounded-md border border-slate-200 border-l-4 border-l-amber-500 bg-white p-4 md:col-span-2">
                    <div className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                      Recommended Comp Package &amp; Sign-On Vesting
                    </div>
                    <div className="mt-1 text-base font-bold text-[#0F2942]">
                      {interview.scorecard.recommendedCompPackage ||
                        interview.scorecard.compBandFit}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-600">
                      Unit Economics: {interview.scorecard.costEffectivenessTier}
                    </div>
                  </div>
                </div>

                <p className="mt-5 text-[15px] leading-relaxed text-slate-800">
                  {interview.scorecard.executiveSummary}
                </p>

                {/* Side-by-Side Strengths vs Risks & Mitigations */}
                <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div className="rounded-md border border-slate-200 border-l-4 border-l-emerald-600 bg-white p-4">
                    <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-emerald-900">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      Top Clinical &amp; Operational Strengths
                    </div>
                    <ul className="mt-3 space-y-2 text-sm text-slate-800">
                      {interview.scorecard.keyStrengths.map((s, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-600" />
                          <span>{s}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-md border border-slate-200 border-l-4 border-l-rose-600 bg-white p-4">
                    <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-rose-900">
                      <AlertTriangle className="h-4 w-4 text-rose-600" />
                      Key Risks &amp; Concrete Mitigations
                    </div>
                    <div className="mt-3 space-y-3 text-sm">
                      {(
                        interview.scorecard.risksWithMitigations ||
                        interview.scorecard.keyRisks.map((r) => ({
                          risk: r,
                          mitigation: "Address directly during 30-60-90 onboarding.",
                        }))
                      ).map((rm, i) => (
                        <div key={i} className="border-b border-slate-100 pb-2.5 last:border-0 last:pb-0">
                          <div className="font-semibold text-[#0F2942]">{rm.risk}</div>
                          <div className="mt-1 text-slate-700">
                            <strong className="text-[#0284C7]">Mitigation:</strong> {rm.mitigation}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* 30-60-90 Day Ramp & Credentialing Plan */}
                <div className="mt-6">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                    30-60-90 Day Ramp &amp; Credentialing Plan
                  </h3>
                  <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
                    {interview.scorecard.onboardingPlan.map((step, i) => (
                      <div
                        key={i}
                        className="rounded-md border border-slate-200 bg-slate-50 p-4 text-sm"
                      >
                        <div className="font-bold text-[#0F2942]">{step.phase}</div>
                        <p className="mt-1.5 text-xs leading-relaxed text-slate-700">{step.focus}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Human-in-the-Loop Recruiter Override & EEOC Audit Trail */}
              <div className="print-memo rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-[#0F2942]">
                      5-Pillar Scores &amp; Human-in-the-Loop Override Audit Trail
                    </h3>
                    <p className="text-xs text-slate-500">
                      Every manual score adjustment requires a short rationale note, logging{" "}
                      <code>AI Score → Recruiter Score</code> for EEOC defensibility.
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800">
                    <ShieldCheck className="h-3.5 w-3.5" /> EEOC Audit Ready
                  </span>
                </div>

                <div className="mt-4 space-y-3">
                  {(interview.liveRubric?.categories || []).map((cat) => {
                    const ov = interview.overrides[cat.category];
                    const isEditing = overrideEditor?.category === cat.category;

                    return (
                      <div
                        key={cat.category}
                        className="rounded-xl border border-slate-200 bg-slate-50/60 p-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="text-sm font-bold text-[#0F2942]">{cat.label}</div>
                            <div className="text-xs text-slate-600">{cat.evidence}</div>
                          </div>

                          <div className="flex items-center gap-2">
                            {ov ? (
                              <div className="flex items-center gap-2">
                                <span className="text-xs text-slate-400 line-through">
                                  AI: {ov.originalScore}/5
                                </span>
                                <span className="rounded-lg bg-amber-100 px-2.5 py-1 text-xs font-extrabold text-amber-900">
                                  Recruiter: {ov.overriddenScore}/5
                                </span>
                                <button
                                  onClick={() => handleClearOverride(cat.category)}
                                  className="no-print rounded-md p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
                                  title="Revert override"
                                >
                                  <RotateCcw className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            ) : (
                              <span className="rounded-lg bg-[#0F2942] px-2.5 py-1 text-xs font-extrabold text-white">
                                {cat.score}/5
                              </span>
                            )}

                            <button
                              onClick={() => {
                                setOverrideError(null);
                                setOverrideEditor({
                                  category: cat.category,
                                  originalScore: cat.score,
                                  newScore: ov ? ov.overriddenScore : cat.score,
                                  reason: ov?.reason || "",
                                });
                              }}
                              className="no-print inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-[#0F2942] hover:bg-slate-50"
                            >
                              <Edit3 className="h-3 w-3" />
                              Override
                            </button>
                          </div>
                        </div>

                        {ov && !isEditing && (
                          <div className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] text-amber-950">
                            <strong>Audit Trail:</strong> {ov.recruiterName} logged{" "}
                            <strong>
                              AI {ov.originalScore}/5 → Recruiter {ov.overriddenScore}/5
                            </strong>{" "}
                            — &ldquo;{ov.reason}&rdquo; ({new Date(ov.timestamp).toLocaleString()}).
                          </div>
                        )}

                        {isEditing && (
                          <div className="mt-3 space-y-2 rounded-xl border border-amber-300 bg-amber-50/70 p-3.5">
                            <div className="flex flex-wrap items-end gap-3">
                              <div>
                                <label className="block text-[11px] font-bold text-[#0F2942]">
                                  Recruiter Score (1–5)
                                </label>
                                <select
                                  value={overrideEditor.newScore}
                                  onChange={(e) =>
                                    setOverrideEditor({
                                      ...overrideEditor,
                                      newScore: Number(e.target.value),
                                    })
                                  }
                                  className="mt-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold"
                                >
                                  {[1, 2, 3, 4, 5].map((n) => (
                                    <option key={n} value={n}>
                                      {n} / 5
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <div className="min-w-[220px] flex-1">
                                <label className="block text-[11px] font-bold text-[#0F2942]">
                                  Mandatory Rationale Note (EEOC Audit Log) *
                                </label>
                                <input
                                  type="text"
                                  value={overrideEditor.reason}
                                  onChange={(e) =>
                                    setOverrideEditor({
                                      ...overrideEditor,
                                      reason: e.target.value,
                                    })
                                  }
                                  placeholder="e.g., Confirmed 12-mi Seekonk cluster solves prior commute concern"
                                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                                />
                              </div>
                              <div className="flex gap-1.5">
                                <button
                                  onClick={handleSaveOverride}
                                  disabled={savingOverride}
                                  className="rounded-lg bg-[#0F2942] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#0284C7]"
                                >
                                  Save Override
                                </button>
                                <button
                                  onClick={() => {
                                    setOverrideError(null);
                                    setOverrideEditor(null);
                                  }}
                                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-600"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                            {overrideError && (
                              <div className="text-[11px] font-semibold text-rose-700">
                                {overrideError}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </section>
      )}
    </div>
  );
}
