"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Clock,
  Edit3,
  Eye,
  Linkedin,
  Loader2,
  Mail,
  MessageSquare,
  Send,
  ShieldAlert,
  Sparkles,
  UserCheck,
} from "lucide-react";
import { ConfidentialQuestionnaireModal } from "@/components/ConfidentialQuestionnaireModal";
import { useToast } from "@/components/ToastProvider";
import type {
  CandidateWithScore,
  OutreachAngle,
  OutreachMessage,
  TimelineEvent,
} from "@/lib/types";

const ANGLES: { id: OutreachAngle; label: string; tagline: string }[] = [
  {
    id: "low-burnout",
    label: "Low-Burnout Flexibility (8 a.m.–7 p.m.)",
    tagline: "Tighter <=15 mi territory clustering & flexible hours",
  },
  {
    id: "comp-bonus",
    label: "Comp + $10,000 Sign-On Bonus",
    tagline: "$80k–$100k FT or $50–$80/hr PT + $10k sign-on",
  },
  {
    id: "clinical-impact",
    label: "Clinical Impact (Early Learners to Teens)",
    tagline: "Diverse developmental caseloads & strong RBT ratios",
  },
  {
    id: "dual-state",
    label: "Dual-State RI/MA Growth",
    tagline: "Cross-border licensure velocity & leadership path",
  },
];

export default function OutreachPage() {
  const { toast } = useToast();
  const [candidates, setCandidates] = useState<CandidateWithScore[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [angle, setAngle] = useState<OutreachAngle>("low-burnout");
  const [messages, setMessages] = useState<OutreachMessage[]>([]);
  const [timeline, setTimeline] = useState<TimelineEvent[]>([]);
  const [dailyCap, setDailyCap] = useState(25);
  const [sentToday, setSentToday] = useState(0);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [actionId, setActionId] = useState<string | null>(null);
  const [edits, setEdits] = useState<Record<string, { subject: string; body: string }>>({});
  const [editingIds, setEditingIds] = useState<Record<string, boolean>>({});
  const [statusFilter, setStatusFilter] = useState<"ALL" | OutreachMessage["status"]>("ALL");
  const [questionnaireOpen, setQuestionnaireOpen] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [cRes, oRes] = await Promise.all([
        fetch("/api/candidates"),
        fetch("/api/outreach"),
      ]);
      const cJson = await cRes.json();
      const oJson = await oRes.json();
      setCandidates(cJson.candidates || []);
      setMessages(oJson.messages || []);
      setTimeline(oJson.timeline || []);
      setDailyCap(oJson.dailyCap ?? 25);
      setSentToday(oJson.sentToday ?? 0);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  function toggleCandidate(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  async function handleGenerate() {
    if (selectedIds.length === 0) return;
    setGenerating(true);
    try {
      const res = await fetch("/api/outreach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ candidateIds: selectedIds, angle }),
      });
      const json = await res.json();
      if (res.ok) {
        setMessages(json.messages || []);
        setSelectedIds([]);
        toast({
          title: `Generated ${json.createdCount} Personalized Drafts`,
          description: `Tailored with "${ANGLES.find((a) => a.id === angle)?.label}" in ${
            json.mode === "live-ai" ? "Live AI" : "Demo Mode"
          }. Ready for Human-in-the-Loop approval.`,
          variant: "success",
        });
      } else {
        toast({
          title: "Generation Failed",
          description: json.error || "Unable to generate drafts.",
          variant: "error",
        });
      }
    } finally {
      setGenerating(false);
    }
  }

  async function handleStatusAction(
    msg: OutreachMessage,
    nextStatus: OutreachMessage["status"]
  ) {
    setActionId(msg.id);
    const edited = edits[msg.id];
    try {
      const res = await fetch("/api/outreach", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: msg.id,
          status: nextStatus,
          subject: edited?.subject ?? msg.subject,
          messageBody: edited?.body ?? msg.body,
        }),
      });
      const json = await res.json();
      if (res.ok) {
        setMessages(json.messages || []);
        setTimeline(json.timeline || []);
        if (nextStatus === "Sent") {
          setSentToday((s) => s + 1);
          toast({
            title: `Simulated Send Logged (${msg.channel})`,
            description: `Delivered to ${msg.candidateName} and recorded on candidate timeline.`,
            variant: "success",
          });
        } else {
          toast({
            title: "Draft Approved",
            description: `${msg.channel} for ${msg.candidateName} approved in HITL queue.`,
            variant: "info",
          });
        }
      } else {
        toast({
          title: "Action Blocked",
          description: json.error || "Unable to update outreach message.",
          variant: "warning",
        });
      }
    } finally {
      setActionId(null);
    }
  }

  const filteredMessages = messages.filter((m) =>
    statusFilter === "ALL" ? true : m.status === statusFilter
  );

  const capPct = Math.min(100, Math.round((sentToday / Math.max(1, dailyCap)) * 100));

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <div className="font-mono text-xs font-semibold uppercase tracking-wider text-[#0284C7]">
            Step 3 of 4
          </div>
          <h1 className="mt-1 text-2xl font-bold text-[#0F2942]">Personal Outreach</h1>
          <p className="mt-1 text-sm text-slate-600">
            Pick an angle, review tailored emails and LinkedIn DMs, and send with one click. Daily
            cap: <strong className="font-mono text-[#0F2942]">{sentToday}/{dailyCap}</strong>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setQuestionnaireOpen(true)}
            className="inline-flex items-center gap-2 rounded-md border border-amber-300 bg-amber-50 px-3.5 py-2 text-sm font-semibold text-[#0F2942] hover:bg-amber-100"
          >
            <ClipboardList className="h-4 w-4 text-amber-700" />
            Preview Candidate Questionnaire
          </button>

          <Link
            href="/interviews/cand-01"
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-[#0F2942] hover:border-[#0284C7] hover:text-[#0284C7]"
          >
            Next: Live Interview
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Left: Message Angle + Candidate Multi-Select Generator */}
        <section className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
            <h2 className="text-sm font-bold text-[#0F2942]">1. Choose Messaging Angle</h2>
            <div className="mt-2.5 space-y-2">
              {ANGLES.map((a) => {
                const active = angle === a.id;
                return (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => setAngle(a.id)}
                    className={`w-full rounded-xl border p-2.5 text-left transition ${
                      active
                        ? "border-[#0284C7] bg-sky-50/80 ring-1 ring-[#0EA5E9]"
                        : "border-slate-200 bg-white hover:bg-slate-50"
                    }`}
                  >
                    <div className="text-xs font-bold text-[#0F2942]">{a.label}</div>
                    <div className="mt-0.5 text-[11px] text-slate-500">{a.tagline}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#0F2942]">2. Select Candidates</h2>
              <span className="rounded-full bg-sky-50 px-2 py-0.5 text-xs font-bold text-[#0284C7]">
                {selectedIds.length} selected
              </span>
            </div>

            {loading ? (
              <div className="flex items-center justify-center py-8 text-xs text-slate-500">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading pipeline...
              </div>
            ) : (
              <div className="mt-3 max-h-64 space-y-2 overflow-y-auto pr-1">
                {candidates.map((c) => {
                  const checked = selectedIds.includes(c.id);
                  return (
                    <label
                      key={c.id}
                      className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-2.5 transition ${
                        checked
                          ? "border-[#0284C7] bg-sky-50/60"
                          : "border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleCandidate(c.id)}
                        className="mt-1 h-4 w-4 rounded accent-[#0284C7]"
                      />
                      <div className="min-w-0 flex-1 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-bold text-[#0F2942]">
                            {c.firstName} {c.lastName}
                          </span>
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                            {c.score.overallScore}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {c.city}, {c.state} • {c.stage}
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
            )}

            <button
              onClick={handleGenerate}
              disabled={selectedIds.length === 0 || generating}
              className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#0F2942] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#0284C7] disabled:opacity-50"
            >
              {generating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4 text-amber-300" />
              )}
              Generate 3-Channel Sequence ({selectedIds.length})
            </button>
          </div>

          {/* CAN-SPAM / Opt-Out Compliance Footer Preview */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#0F2942]">
              <ShieldAlert className="h-4 w-4 text-[#0284C7]" />
              CAN-SPAM &amp; TCPA Opt-Out Footer
            </div>
            <div className="mt-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-[11px] leading-relaxed text-slate-500">
              Sent by <strong>ABA Clinical Recruiting</strong> • Serving RI &amp; MA
              (Providence, RI 02906). Based on public NPPES / state behavior analyst licensure
              records. <span className="underline">One-click Unsubscribe</span> • SMS honors{" "}
              <strong>STOP</strong> immediately.
            </div>
          </div>
        </section>

        {/* Right: Authentic Channel Previews + HITL Approval Queue */}
        <section className="space-y-6 lg:col-span-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-bold text-[#0F2942]">
                  Ready to Send ({filteredMessages.length})
                </h2>
                <p className="text-xs text-slate-600">
                  3-touch sequence (Day 1 → Day 4 → Day 9). Stops automatically on reply. Nothing
                  sends until you approve.
                </p>
              </div>
              <div className="flex gap-1">
                {(["ALL", "Pending Approval", "Approved", "Sent"] as const).map((st) => (
                  <button
                    key={st}
                    onClick={() => setStatusFilter(st)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                      statusFilter === st
                        ? "bg-[#0F2942] text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {st === "ALL" ? "All" : st}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4 space-y-4">
              {filteredMessages.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-xs text-slate-500">
                  No outreach messages in this filter. Pick a messaging angle &amp; candidate on the
                  left to generate tailored drafts.
                </div>
              ) : (
                filteredMessages.map((msg) => {
                  const currentSubject = edits[msg.id]?.subject ?? msg.subject;
                  const currentBody = edits[msg.id]?.body ?? msg.body;
                  const isSent = msg.status === "Sent";
                  const isEditing = Boolean(editingIds[msg.id]) && !isSent;

                  const ChannelIcon =
                    msg.channel === "Email"
                      ? Mail
                      : msg.channel === "LinkedIn DM"
                        ? Linkedin
                        : MessageSquare;

                  return (
                    <div
                      key={msg.id}
                      className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-1 text-xs font-bold text-[#0F2942] shadow-2xs ring-1 ring-slate-200">
                            <ChannelIcon className="h-3.5 w-3.5 text-[#0284C7]" />
                            {msg.channel}
                          </span>
                          <span className="text-sm font-bold text-[#0F2942]">
                            {msg.candidateName}
                          </span>
                          <span className="text-xs text-slate-500">({msg.candidateState})</span>
                        </div>
                        <div className="flex items-center gap-2">
                          {!isSent && (
                            <button
                              type="button"
                              onClick={() =>
                                setEditingIds((prev) => ({ ...prev, [msg.id]: !prev[msg.id] }))
                              }
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100"
                            >
                              {isEditing ? (
                                <>
                                  <Eye className="h-3 w-3" /> Preview
                                </>
                              ) : (
                                <>
                                  <Edit3 className="h-3 w-3" /> Edit Copy
                                </>
                              )}
                            </button>
                          )}
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                              msg.status === "Sent"
                                ? "bg-emerald-100 text-emerald-800"
                                : msg.status === "Approved"
                                  ? "bg-sky-100 text-[#0284C7]"
                                  : "bg-amber-100 text-amber-900"
                            }`}
                          >
                            {msg.status}
                          </span>
                        </div>
                      </div>

                      {/* Authentic Visual Preview vs Inline Editor */}
                      <div className="mt-3">
                        {isEditing ? (
                          <div className="space-y-2">
                            <input
                              type="text"
                              value={currentSubject}
                              onChange={(e) =>
                                setEdits((prev) => ({
                                  ...prev,
                                  [msg.id]: { subject: e.target.value, body: currentBody },
                                }))
                              }
                              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#0F2942]"
                            />
                            <textarea
                              rows={msg.channel === "Email" ? 6 : 3}
                              value={currentBody}
                              onChange={(e) =>
                                setEdits((prev) => ({
                                  ...prev,
                                  [msg.id]: { subject: currentSubject, body: e.target.value },
                                }))
                              }
                              className="w-full rounded-lg border border-slate-300 bg-white p-3 text-xs leading-relaxed text-slate-700"
                            />
                          </div>
                        ) : msg.channel === "Email" ? (
                          /* Gmail-Style Email Frame */
                          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs">
                            <div className="border-b border-slate-100 bg-slate-50 px-4 py-2.5 text-xs">
                              <div className="font-bold text-[#0F2942]">{currentSubject}</div>
                              <div className="mt-0.5 text-[11px] text-slate-500">
                                From: <strong>ABA Clinical Recruiting</strong>{" "}
                                &lt;recruiting@aba-talent.example.com&gt; • To: {msg.candidateName}
                              </div>
                            </div>
                            <div className="whitespace-pre-line px-4 py-3 text-xs leading-relaxed text-slate-700">
                              {currentBody}
                            </div>
                            <div className="border-t border-slate-100 bg-slate-50/70 px-4 py-2 text-[10px] text-slate-400">
                              ABA Clinical Recruiting • RI &amp; MA • Unsubscribe anytime • Auto
                              Stop-on-Reply enabled
                            </div>
                          </div>
                        ) : msg.channel === "LinkedIn DM" ? (
                          /* LinkedIn Message Bubble Frame */
                          <div className="rounded-xl border border-sky-200 bg-white p-3.5 shadow-2xs">
                            <div className="flex items-center gap-2 border-b border-slate-100 pb-2">
                              <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#0A66C2] text-[10px] font-bold text-white">
                                BT
                              </div>
                              <div className="text-xs">
                                <div className="font-bold text-[#0F2942]">
                                  ABA Clinical Recruiting
                                </div>
                                <div className="text-[10px] text-slate-400">
                                  LinkedIn InMail / Direct Message
                                </div>
                              </div>
                            </div>
                            <div className="mt-2.5 rounded-2xl rounded-tl-xs bg-sky-50/80 p-3 text-xs leading-relaxed text-[#0F2942]">
                              {currentBody}
                            </div>
                          </div>
                        ) : (
                          /* Opt-In SMS Bubble */
                          <div className="rounded-xl border border-emerald-200 bg-white p-3.5 shadow-2xs">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                              TCPA Opt-In SMS Preview
                            </div>
                            <div className="mt-1.5 max-w-md rounded-2xl rounded-bl-xs bg-emerald-600 px-3.5 py-2.5 text-xs leading-relaxed text-white">
                              {currentBody}
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                          {msg.sentAt ? (
                            <>
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                              Sent {new Date(msg.sentAt).toLocaleString()}
                            </>
                          ) : (
                            `Drafted ${new Date(msg.createdAt).toLocaleString()}`
                          )}
                        </div>

                        {!isSent && (
                          <div className="flex items-center gap-2">
                            {msg.status === "Pending Approval" && (
                              <button
                                onClick={() => handleStatusAction(msg, "Approved")}
                                disabled={actionId === msg.id}
                                className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-[#0284C7] hover:bg-sky-100"
                              >
                                <UserCheck className="h-3.5 w-3.5" />
                                Approve Draft
                              </button>
                            )}
                            <button
                              onClick={() => handleStatusAction(msg, "Sent")}
                              disabled={actionId === msg.id}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#0284C7] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0F2942] disabled:opacity-50"
                            >
                              {actionId === msg.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Send className="h-3.5 w-3.5" />
                              )}
                              Simulate Send &amp; Log
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Candidate Outreach Timeline */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-[#0284C7]" />
              <h2 className="text-sm font-bold text-[#0F2942]">Recent Candidate Activity Timeline</h2>
            </div>
            <div className="mt-3 max-h-52 space-y-2.5 overflow-y-auto">
              {timeline.slice(0, 12).map((evt) => (
                <div
                  key={evt.id}
                  className="flex items-start justify-between gap-3 border-l-2 border-[#0EA5E9] pl-3 text-xs"
                >
                  <div>
                    <span className="font-bold text-[#0F2942]">{evt.eventType}: </span>
                    <span className="text-slate-600">{evt.summary}</span>
                  </div>
                  <span className="shrink-0 text-[10px] text-slate-400">
                    {new Date(evt.createdAt).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>

      <ConfidentialQuestionnaireModal
        open={questionnaireOpen}
        onClose={() => setQuestionnaireOpen(false)}
      />
    </div>
  );
}
