"use client";

import { useState } from "react";
import { CheckCircle2, HeartHandshake, Lock, Sparkles, X } from "lucide-react";
import { useToast } from "./ToastProvider";

interface Props {
  open: boolean;
  onClose: () => void;
}

const SETTINGS = ["Center", "Home", "School", "Community"];
const REGIONS = [
  "Greater Providence (RI)",
  "Warwick / Kent County (RI)",
  "RI/MA Border (Attleboro / Pawtucket)",
  "South Coast MA (Fall River / New Bedford)",
  "Worcester / Central MA",
  "Greater Boston / South Shore (MA)",
];

export function ConfidentialQuestionnaireModal({ open, onClose }: Props) {
  const { toast } = useToast();
  const [selectedSettings, setSelectedSettings] = useState<string[]>(["Center", "Home"]);
  const [employment, setEmployment] = useState("Full-Time ($80k–$100k + $10k sign-on)");
  const [selectedRegions, setSelectedRegions] = useState<string[]>([
    "Greater Providence (RI)",
    "RI/MA Border (Attleboro / Pawtucket)",
  ]);
  const [billableHrs, setBillableHrs] = useState(26);
  const [bestWorkNote, setBestWorkNote] = useState(
    "Tightly clustered caseload within 15 miles, dedicated authorization support, and collaborative RBT supervision."
  );
  const [submitted, setSubmitted] = useState(false);

  if (!open) return null;

  function toggleItem(list: string[], value: string, setter: (v: string[]) => void) {
    setter(list.includes(value) ? list.filter((x) => x !== value) : [...list, value]);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitted(true);
    toast({
      title: "Confidential Questionnaire Preview Submitted",
      description: "In production, responses automatically update the candidate's Fit Score & stage.",
      variant: "success",
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F2942]/55 p-4"
      onClick={onClose}
    >
      <div
        className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-[#0F2942] px-6 py-5 text-white">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15">
                <HeartHandshake className="h-5 w-5 text-amber-300" />
              </div>
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-sky-200">
                  ABA Clinical Recruiting • Clinician-First Intake
                </div>
                <h2 className="text-lg font-extrabold">Quick, Confidential Questionnaire</h2>
              </div>
            </div>
            <button
              onClick={onClose}
              className="rounded-lg p-1 text-white/70 hover:bg-white/15 hover:text-white"
              aria-label="Close modal"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <p className="mt-2.5 flex items-center gap-1.5 text-xs text-sky-100">
            <Lock className="h-3.5 w-3.5 text-amber-300" />
            <strong>No application. No commitment.</strong> You decide where it goes from there.
          </p>
        </div>

        {submitted ? (
          <div className="p-8 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
              <CheckCircle2 className="h-7 w-7" />
            </div>
            <h3 className="mt-3 text-lg font-bold text-[#0F2942]">
              Preferences Captured Confidentially
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              A Clinical Hiring Partner will review your{" "}
              <strong>{selectedSettings.join("/")}</strong> preferences ({billableHrs} billable
              hrs/wk) and reach out only if we have an exact match in your chosen corridor.
            </p>
            <div className="mt-5 flex justify-center gap-2">
              <button
                onClick={() => setSubmitted(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Edit Responses
              </button>
              <button
                onClick={() => {
                  setSubmitted(false);
                  onClose();
                }}
                className="rounded-lg bg-[#0F2942] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0284C7]"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5 p-6 text-xs">
            {/* Q1 */}
            <div>
              <label className="block font-bold text-[#0F2942]">
                1. Preferred Clinical Settings (select all that fit)
              </label>
              <div className="mt-2 flex flex-wrap gap-2">
                {SETTINGS.map((s) => {
                  const active = selectedSettings.includes(s);
                  return (
                    <button
                      key={s}
                      type="button"
                      onClick={() => toggleItem(selectedSettings, s, setSelectedSettings)}
                      className={`rounded-lg border px-3 py-1.5 font-semibold transition ${
                        active
                          ? "border-[#0284C7] bg-sky-50 text-[#0F2942] ring-1 ring-[#0EA5E9]"
                          : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                      }`}
                    >
                      {s}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Q2 */}
            <div>
              <label className="block font-bold text-[#0F2942]">
                2. Full-Time vs. Part-Time Preference
              </label>
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                {[
                  "Full-Time ($80k–$100k + $10k sign-on)",
                  "Part-Time ($50–$80/hr)",
                  "Open to Either",
                ].map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setEmployment(opt)}
                    className={`rounded-lg border p-2.5 text-left font-semibold transition ${
                      employment === opt
                        ? "border-[#0284C7] bg-sky-50 text-[#0F2942] ring-1 ring-[#0EA5E9]"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>

            {/* Q3 */}
            <div>
              <label className="block font-bold text-[#0F2942]">
                3. Preferred RI / MA Regions
              </label>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {REGIONS.map((r) => {
                  const active = selectedRegions.includes(r);
                  return (
                    <button
                      key={r}
                      type="button"
                      onClick={() => toggleItem(selectedRegions, r, setSelectedRegions)}
                      className={`rounded-full border px-3 py-1 text-[11px] font-semibold transition ${
                        active
                          ? "border-[#0284C7] bg-[#0F2942] text-white"
                          : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                      }`}
                    >
                      {r}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Q4 */}
            <div>
              <div className="flex items-center justify-between">
                <label className="font-bold text-[#0F2942]">
                  4. Target Weekly Billable Hours (Flexible 8 a.m.–7 p.m.)
                </label>
                <span className="rounded bg-amber-100 px-2 py-0.5 font-extrabold text-amber-900">
                  {billableHrs} hrs/wk
                </span>
              </div>
              <input
                type="range"
                min={15}
                max={30}
                step={1}
                value={billableHrs}
                onChange={(e) => setBillableHrs(Number(e.target.value))}
                className="mt-2 w-full accent-[#0284C7]"
              />
            </div>

            {/* Q5 */}
            <div>
              <label className="block font-bold text-[#0F2942]">
                5. What would help you do your best clinical work?
              </label>
              <textarea
                rows={3}
                value={bestWorkNote}
                onChange={(e) => setBestWorkNote(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-300 p-3 text-xs text-slate-700 focus:border-[#0EA5E9] focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-between border-t border-slate-100 pt-4">
              <span className="text-[11px] text-slate-500">
                100% confidential • Takes &lt;90 seconds
              </span>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0284C7] px-4 py-2 text-xs font-bold text-white hover:bg-[#0F2942]"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Submit Confidential Preview
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
