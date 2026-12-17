import { GoogleGenAI } from "@google/genai";
import type {
  Candidate,
  LiveRubricSnapshot,
  OutreachAngle,
  OverrideEntry,
  PostInterviewScorecard,
  PrepQuestion,
  RubricCategoryScore,
  TaggedFollowUpProbe,
} from "./types";

export function isLiveAIEnabled(): boolean {
  return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0);
}

function getClient(): GoogleGenAI | null {
  if (!isLiveAIEnabled()) return null;
  return new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY!.trim() });
}

async function generateJsonWithGemini<T>(prompt: string): Promise<T | null> {
  const client = getClient();
  if (!client) return null;
  try {
    const response = await client.models.generateContent({
      model: "gemini-2.5-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
      },
    });
    const text = response.text;
    if (!text) return null;
    return JSON.parse(text) as T;
  } catch (err) {
    console.warn(
      "[ABA Talent AI] Gemini fallback triggered:",
      err instanceof Error ? err.message : err
    );
    return null;
  }
}

const ANGLE_DESCRIPTIONS: Record<OutreachAngle, string> = {
  "low-burnout":
    "Low-Burnout Flexibility: emphasize flexible 8 a.m.–7 p.m. scheduling, tight clustered RI/MA territories (no 45-min windshield burnout), and sustainable caseloads.",
  "comp-bonus":
    "Comp + $10,000 Sign-On Bonus: emphasize transparent $80,000–$100,000/yr FT or $50–$80/hr PT rates plus the $10,000 sign-on bonus.",
  "clinical-impact":
    "Clinical Impact (Early Learners to Teens): emphasize collaborative ABA programming across early learners, school-age kids, and teens with high RBT support.",
  "dual-state":
    "Dual-State RI/MA Growth: emphasize leveraging RI LBA + MA LABA licensure across the RI/MA border with fast credentialing and clinical leadership growth.",
};

export interface GeneratedOutreachDrafts {
  email: { subject: string; body: string };
  linkedin: { subject: string; body: string };
  sms: { subject: string; body: string };
  mode: "live-ai" | "demo";
}

export async function generateOutreachSequence(
  candidate: Candidate,
  angle: OutreachAngle = "low-burnout"
): Promise<GeneratedOutreachDrafts> {
  const dualText =
    candidate.riLba && candidate.maLaba
      ? "dual RI LBA + MA LABA licensure"
      : candidate.riLba
        ? "RI LBA licensure"
        : "MA LABA licensure";

  const settingsText = candidate.settingMatch.join(", ") || "Center & Home";
  const ageText = candidate.ageGroups.join(", ") || "early learners and school-age kids";
  const angleNote = ANGLE_DESCRIPTIONS[angle] || ANGLE_DESCRIPTIONS["low-burnout"];

  const prompt = `You are a healthcare recruiting specialist for an ABA therapy practice serving Rhode Island and Massachusetts.
Write personalized, warm, concise recruiting outreach for this BCBA candidate:
- Name: ${candidate.firstName} ${candidate.lastName} (${candidate.credentials})
- Location: ${candidate.city}, ${candidate.state} (${candidate.commuteZone})
- Licensure: ${dualText}
- Settings: ${settingsText}
- Age groups: ${ageText}
- Preference: ${candidate.employmentPreference}
- Selected Messaging Angle: ${angleNote}

Include our clinical practice's value proposition:
- Full-time $80,000–$100,000/yr | Part-time $50–$80/hr | $10,000 sign-on bonus
- Flexible 8 a.m.–7 p.m. hours | Early learners, school-age kids, and teens across RI & MA
- Low-friction CTA: "Quick, confidential questionnaire — no application, no commitment."

Return strict JSON:
{
  "email": { "subject": "...", "body": "..." },
  "linkedin": { "subject": "...", "body": "..." },
  "sms": { "subject": "...", "body": "..." }
}`;

  const aiResult = await generateJsonWithGemini<{
    email: { subject: string; body: string };
    linkedin: { subject: string; body: string };
    sms: { subject: string; body: string };
  }>(prompt);

  if (aiResult?.email?.body && aiResult?.linkedin?.body && aiResult?.sms?.body) {
    return { ...aiResult, mode: "live-ai" };
  }

  // Angle-specific high-quality deterministic drafts
  const angleLead: Record<OutreachAngle, { subjectPrefix: string; hook: string; dmHook: string }> = {
    "low-burnout": {
      subjectPrefix: `Tighter ${candidate.city} territory & flexible 8 a.m.–7 p.m. BCBA role`,
      hook: `We built our clinician-first model specifically to eliminate 45-minute windshield burnout—clustering ${settingsText.toLowerCase()} caseloads tightly around ${candidate.city} with flexible 8 a.m.–7 p.m. scheduling.`,
      dmHook: `we're eliminating windshield burnout with clustered ${candidate.city} territories & flexible 8 a.m.–7 p.m. hours`,
    },
    "comp-bonus": {
      subjectPrefix: `$80k–$100k FT (or $50–$80/hr PT) + $10k sign-on — ${candidate.city} BCBA`,
      hook: `We're offering transparent compensation—$80,000–$100,000/yr FT or $50–$80/hr PT—paired with a $10,000 sign-on bonus and sustainable 25–30 billable hr/wk targets.`,
      dmHook: `we're hiring BCBAs near ${candidate.city} at $80k–$100k FT (or $50–$80/hr PT) + a $10,000 sign-on bonus`,
    },
    "clinical-impact": {
      subjectPrefix: `High-impact ABA across early learners, school-age & teens (${candidate.state})`,
      hook: `Your experience with ${ageText.toLowerCase()} aligns directly with our clinical mission—supporting early learners, school-age kids, and teens across Center, Home, School, and Community settings with strong RBT coaching ratios.`,
      dmHook: `loved your work with ${ageText.toLowerCase()}! We're growing our clinical team serving early learners to teens across RI & MA`,
    },
    "dual-state": {
      subjectPrefix: `RI/MA Growth Opportunity for ${dualText.toUpperCase()} — Regional ABA Practice`,
      hook: `Clinicians with ${dualText} are our fastest-ramping clinical leaders across the RI/MA border—enabling immediate cross-state flexibility, fast payer credentialing, and priority territory choice around ${candidate.city}.`,
      dmHook: `your ${dualText} near ${candidate.city} is a standout fit for our expanding RI/MA border team`,
    },
  };

  const chosen = angleLead[angle] || angleLead["low-burnout"];

  return {
    mode: "demo",
    email: {
      subject: chosen.subjectPrefix,
      body: `Hi ${candidate.firstName},\n\nI came across your ${dualText} profile near ${candidate.city}, ${candidate.state}, and your background supporting ${ageText.toLowerCase()} in ${settingsText.toLowerCase()} settings stood out.\n\n${chosen.hook}\n\nHere's the role snapshot:\n• Full-Time $80,000–$100,000/yr | Part-Time $50–$80/hr | $10,000 sign-on bonus\n• Flexible 8 a.m.–7 p.m. scheduling tailored around your preferred territory (${candidate.commuteZone || `${candidate.city} area`})\n• Early learners, school-age kids, and teens across RI & MA\n\nIf you're open to a low-pressure look, we start with a quick, confidential questionnaire — no application, no commitment. You decide where it goes from there.\n\nWarm regards,\nClinical Recruiting Team\nRhode Island & Massachusetts`,
    },
    linkedin: {
      subject: `${candidate.state} BCBA Opportunity — RI & MA ABA Practice`,
      body: `Hi ${candidate.firstName}! Noticed your ${dualText} work around ${candidate.city} — ${chosen.dmHook}. Full-Time ($80k–$100k + $10k sign-on) or Part-Time ($50–$80/hr), flexible 8 a.m.–7 p.m. hours. Open to our quick, confidential questionnaire — no application, no commitment?`,
    },
    sms: {
      subject: "Opt-In SMS Draft",
      body: `Hi ${candidate.firstName}, this is our ABA recruiting team (${candidate.state}). We're hiring BCBAs ($80k-$100k FT or $50-$80/hr PT, $10k sign-on, flexible 8am-7pm hrs). Interested in a quick, confidential questionnaire — no application, no commitment? Reply STOP to opt out.`,
    },
  };
}

export async function generateInterviewPrepGuide(
  candidate: Candidate
): Promise<{ questions: PrepQuestion[]; mode: "live-ai" | "demo" }> {
  const prompt = `You are an expert ABA Clinical Director and Recruiting Copilot for an RI & MA ABA therapy practice.
Generate 9 tailored BCBA interview questions for ${candidate.firstName} ${candidate.lastName} (${candidate.credentials}, ${candidate.city}, ${candidate.state}, ${candidate.yearsExperience} yrs exp, ${candidate.rbtSupervisionExp} RBTs supervised, settings: ${candidate.settingMatch.join(", ")}, expected comp: ${candidate.expectedComp}, ${candidate.employmentPreference}).

Cover these 5 exact category keys (2 questions each for the first 4, 1-2 for the 5th):
- "clinical" ("Clinical Competence (ABA/BIPs)")
- "supervision" ("RBT Supervision & Leadership")
- "territory" ("Territory & Setting Flexibility")
- "compensation" ("Comp & Schedule Alignment")
- "retention" ("Retention Risk Probes")

Return strict JSON array of objects:
[{ "id": "q1", "category": "clinical", "categoryLabel": "Clinical Competence (ABA/BIPs)", "question": "...", "strongAnswer": "...", "redFlags": "..." }]`;

  const aiQuestions = await generateJsonWithGemini<PrepQuestion[]>(prompt);
  if (Array.isArray(aiQuestions) && aiQuestions.length >= 5) {
    return { questions: aiQuestions, mode: "live-ai" };
  }

  const dualNote =
    candidate.riLba && candidate.maLaba
      ? "since you already hold both RI LBA and MA LABA licenses"
      : `given your current ${candidate.riLba ? "RI LBA" : "MA LABA"} license`;

  const questions: PrepQuestion[] = [
    {
      id: "q1",
      category: "clinical",
      categoryLabel: "Clinical Competence (ABA/BIPs)",
      question: `Walk me through a complex Functional Behavior Assessment (FBA) and Behavior Intervention Plan (BIP) you authored for ${candidate.ageGroups[0] || "an early learner or school-age client"} where the initial intervention stalled.`,
      strongAnswer:
        "Clearly articulates function-based hypothesis testing (ABC data, IISCA/FA), systematic plan modification based on visual analysis of graphed data, caregiver buy-in, and trauma-informed/assent-based adjustments.",
      redFlags:
        "Relies on generic cookie-cutter BIPs, cannot distinguish function from topography, or blames client/family non-compliance without evaluating treatment integrity.",
    },
    {
      id: "q2",
      category: "clinical",
      categoryLabel: "Clinical Competence (ABA/BIPs)",
      question:
        "How do you adapt skill-acquisition programming and parent training when transitioning a learner across early-learner, school-age, and teen developmental stages?",
      strongAnswer:
        "Demonstrates mastery of VB-MAPP/ABLLS-R for early learners and AFLS/PEAKS/executive-functioning & self-advocacy goals for school-age kids and teens, with measurable caregiver generalization targets.",
      redFlags:
        "Only comfortable with rote DTT table work for toddlers; unable to design naturalistic, socially valid goals for older learners.",
    },
    {
      id: "q3",
      category: "supervision",
      categoryLabel: "RBT Supervision & Leadership",
      question: `You've supervised roughly ${candidate.rbtSupervisionExp} RBTs in prior roles. Describe how you use Behavioral Skills Training (BST) and IOA checks to keep treatment fidelity high while preventing RBT burnout.`,
      strongAnswer:
        "Provides concrete BST cadence (instruction, modeling, rehearsal, feedback), pairs corrective feedback with positive reinforcement, tracks RBT confidence, and maintains >85% supervisee retention.",
      redFlags:
        "Treats supervision as passive compliance hours, gives punitive feedback, or avoids direct modeling during difficult sessions.",
    },
    {
      id: "q4",
      category: "supervision",
      categoryLabel: "RBT Supervision & Leadership",
      question:
        "Tell me about a time an RBT on your team was struggling with session pacing or parent communication. How did you coach them to a turnaround?",
      strongAnswer:
        "Shows structured coaching, role-play, clear follow-up metrics, and empathy. Takes ownership as clinical leader rather than escalating immediately to HR.",
      redFlags:
        "Requests immediate removal of the RBT from the case without coaching attempts or avoids difficult conversations.",
    },
    {
      id: "q5",
      category: "territory",
      categoryLabel: "Territory & Setting Flexibility",
      question: `Your current territory centers around ${candidate.city}, ${candidate.state} (~${candidate.estimatedDriveMiles} mi radius), ${dualNote}. How do you prefer balancing center, in-home, and school/community sessions across a typical week?`,
      strongAnswer:
        "Welcomes a structured hybrid cluster (e.g., center/school blocks + tightly clustered in-home visits within 15 miles) and understands how route clustering protects billable utilization.",
      redFlags:
        "Refuses any in-home or school collaboration, or expects unrealistic 100% remote supervision.",
    },
    {
      id: "q6",
      category: "territory",
      categoryLabel: "Territory & Setting Flexibility",
      question:
        "How do you handle last-minute client cancellations in home or community settings so your weekly billable target (25–30 hrs/wk) stays healthy without sacrificing clinical quality?",
      strongAnswer:
        "Proactively uses cancellation time for protocol modifications, caregiver coaching telehealth makeups, RBT overlap swaps, or indirect treatment-plan updates.",
      redFlags:
        "Views cancellations as passive downtime with no contingency workflow, leading to chronic sub-22 hr/wk utilization.",
    },
    {
      id: "q7",
      category: "compensation",
      categoryLabel: "Comp & Schedule Alignment",
      question: `We offer Full-Time ($80k–$100k/yr + $10k sign-on) and Part-Time ($50–$80/hr) with flexible 8 a.m.–7 p.m. scheduling. Given your ${candidate.employmentPreference} preference (${candidate.expectedComp}), what does an ideal weekly cadence look like for you?`,
      strongAnswer:
        "Transparent about target hours (e.g., 26–28 billable hrs/wk FT or 18–22 hrs/wk PT), clear on peak after-school 3–6:30 p.m. coverage availability, and aligned with our compensation band.",
      redFlags:
        "Expects top-of-band FT salary with <22 billable hrs/wk, or unavailable during all after-school peak hours (3–6 p.m.).",
    },
    {
      id: "q8",
      category: "retention",
      categoryLabel: "Retention Risk Probes",
      question:
        "Looking back at your last two ABA organizations, what specifically made you stay — and what operational friction eventually pushed you to look elsewhere?",
      strongAnswer:
        "Articulates concrete, solvable operational needs (reasonable caseload cap, responsive scheduling, clinical mentorship) and demonstrates constructive problem-solving.",
      redFlags:
        "History of sub-9-month hops with recurring interpersonal conflict, or expectations mismatched with community-based ABA realities.",
    },
    {
      id: "q9",
      category: "retention",
      categoryLabel: "Retention Risk Probes",
      question:
        "What would make you look back 18 months from now and say joining our clinical team was the best move of your career?",
      strongAnswer:
        "Connects long-term retention to clinical autonomy, RBT team stability, predictable commute radius, and measurable client progress.",
      redFlags:
        "Purely transactional focus on the $10k sign-on bonus with no interest in caseload continuity or team growth.",
    },
  ];

  return { questions, mode: "demo" };
}

function computeTalkRatio(transcript: string): { recruiterPct: number; candidatePct: number } {
  // Normalize inline speaker tags onto separate lines so both multiline and single-line transcripts parse cleanly
  const normalized = transcript.replace(
    /\s+(?=(?:Interviewer|Recruiter|Hiring Manager|Partner|Candidate|BCBA|Clinician):)/gi,
    "\n"
  );
  const lines = normalized.split(/\r?\n/).filter((l) => l.trim().length > 0);
  let recruiterWords = 0;
  let candidateWords = 0;
  let currentSpeaker: "recruiter" | "candidate" = "candidate";

  for (const line of lines) {
    const trimmed = line.trim();
    if (/^(interviewer|recruiter|hiring manager|partner):/i.test(trimmed)) {
      currentSpeaker = "recruiter";
      recruiterWords += trimmed.replace(/^[^:]+:/, "").trim().split(/\s+/).filter(Boolean).length;
    } else if (/^(candidate|bcba|clinician):/i.test(trimmed)) {
      currentSpeaker = "candidate";
      candidateWords += trimmed.replace(/^[^:]+:/, "").trim().split(/\s+/).filter(Boolean).length;
    } else {
      const count = trimmed.split(/\s+/).filter(Boolean).length;
      if (currentSpeaker === "recruiter") recruiterWords += count;
      else candidateWords += count;
    }
  }

  const total = recruiterWords + candidateWords;
  if (total === 0) return { recruiterPct: 30, candidatePct: 70 };
  const recruiterPct = Math.round((recruiterWords / total) * 100);
  return { recruiterPct, candidatePct: 100 - recruiterPct };
}

function extractVerbatimSnippet(transcript: string, regex: RegExp): string | undefined {
  const sentences = transcript
    .replace(/\r?\n/g, " ")
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.replace(/^(Interviewer|Recruiter|Candidate):\s*/i, "").trim())
    .filter((s) => s.length > 18);

  const match = sentences.find((s) => regex.test(s));
  if (!match) return undefined;
  return match.length > 135 ? `${match.slice(0, 132)}...` : match;
}

export async function gradeLiveInterviewSnapshot(
  candidate: Candidate,
  transcript: string
): Promise<LiveRubricSnapshot> {
  const talkRatio = computeTalkRatio(transcript);

  const prompt = `You are a real-time BCBA Interview Coaching HUD for an RI & MA ABA therapy practice.
Analyze this live interview transcript/notes for ${candidate.firstName} ${candidate.lastName} (${candidate.city}, ${candidate.state}, expected ${candidate.expectedComp}).

Transcript:
"""
${transcript}
"""

Score each of the 5 categories on a 1 to 5 scale (1=Poor/Red Flag, 3=Solid/Meets Bar, 5=Exceptional), assign confidence ("High"|"Medium"|"Low") and confidencePct (40-98), pull a short verbatim evidenceSnippet quote from the transcript when available, list 2-4 detected strengths, 1-3 detected red flags, and 2-3 prioritized taggedProbes ("Verify Red Flag" | "Dig Deeper" | "Close Candidate").

Return strict JSON:
{
  "categories": [
    { "category": "clinical", "label": "Clinical Competence (ABA/BIPs)", "score": 4, "confidence": "High", "confidencePct": 90, "evidence": "...", "evidenceSnippet": "..." },
    { "category": "supervision", "label": "RBT Supervision & Leadership", "score": 4, "confidence": "High", "confidencePct": 88, "evidence": "...", "evidenceSnippet": "..." },
    { "category": "territory", "label": "Territory & Setting Fit", "score": 4, "confidence": "Medium", "confidencePct": 76, "evidence": "...", "evidenceSnippet": "..." },
    { "category": "compensation", "label": "Comp & Schedule Alignment", "score": 4, "confidence": "Medium", "confidencePct": 78, "evidence": "...", "evidenceSnippet": "..." },
    { "category": "retention", "label": "Retention Signals", "score": 4, "confidence": "Medium", "confidencePct": 74, "evidence": "...", "evidenceSnippet": "..." }
  ],
  "detectedStrengths": ["..."],
  "detectedRedFlags": ["..."],
  "taggedProbes": [
    { "tag": "Verify Red Flag", "question": "...", "reason": "..." }
  ]
}`;

  const aiRubric = await generateJsonWithGemini<{
    categories: RubricCategoryScore[];
    detectedStrengths: string[];
    detectedRedFlags: string[];
    taggedProbes?: TaggedFollowUpProbe[];
    suggestedFollowUps?: string[];
  }>(prompt);

  if (aiRubric?.categories?.length === 5) {
    const taggedProbes = aiRubric.taggedProbes || [];
    return {
      categories: aiRubric.categories.map((c) => ({
        ...c,
        confidencePct: c.confidencePct ?? (c.confidence === "High" ? 90 : c.confidence === "Medium" ? 72 : 48),
      })),
      detectedStrengths: aiRubric.detectedStrengths || [],
      detectedRedFlags: aiRubric.detectedRedFlags || [],
      suggestedFollowUps:
        aiRubric.suggestedFollowUps || taggedProbes.map((p) => p.question),
      taggedProbes,
      talkRatio,
      greenFlagCount: (aiRubric.detectedStrengths || []).length,
      riskSignalCount: (aiRubric.detectedRedFlags || []).length,
      gradedAt: new Date().toISOString(),
      mode: "live-ai",
    };
  }

  // Deterministic signal-based analyzer with verbatim quote extraction & tagged probes
  const lower = transcript.toLowerCase();
  const wordCount = transcript.trim().split(/\s+/).filter(Boolean).length;

  const hasClinical =
    /(fba|bip|abc|vb-mapp|ablls|afls|assent|function|graphed|data|parent training|caregiver|fct)/i.test(lower);
  const hasClinicalStrong =
    /(iisca|trauma-informed|fidelity|generalization|visual analysis|function-based|78%|assent-based)/i.test(lower);
  const hasSupervision =
    /(rbt|bst|supervis|ioa|coach|feedback|modeling|retention|mentorship)/i.test(lower);
  const hasDualLicensure = /(dual|ri lba|ma laba|both|rhode island and massachusetts)/i.test(lower);
  const hasTerritory =
    /(hybrid|center|school|home|radius|miles|providence|attleboro|warwick|commute|cluster|cancel|pawtucket|seekonk)/i.test(lower);
  const hasCommuteBurnout =
    /(45-minute|45 minute|40 miles|windshield|burnout|long drive|commute fatigue|too much driving)/i.test(lower);
  const hasTerritoryRisk =
    /(refuse|hate driving|only remote|no home)/i.test(lower);
  const hasComp =
    /(80|85|90|92|95|100|65|70|sign-on|full-time|part-time|billable|25|26|27|28|30|after-school|flexible|schedule)/i.test(lower);
  const hasCompRisk =
    /(110|115|120|no evening|no after-school|only 15 hours)/i.test(lower);
  const hasAdminCaseloadProbe =
    /(caseload cap|admin|administrative|authorization|scheduler|support)/i.test(lower);
  const hasRetention =
    /(stay|long-term|burnout|caseload|stability|18 months|2\+ year|growth|culture|left because)/i.test(lower);
  const hasRetentionRisk =
    /(just for the bonus|short term|6 months|job hop|conflict)/i.test(lower);

  const clinicalScore = hasClinicalStrong ? 5 : hasClinical ? 4 : wordCount > 25 ? 3 : 2;
  const supervisionScore = hasSupervision
    ? /(bst|ioa|90%|retention)/i.test(lower)
      ? 5
      : 4
    : wordCount > 30
      ? 3
      : 2;
  const territoryScore = hasTerritoryRisk
    ? 2
    : hasCommuteBurnout
      ? 3
      : hasTerritory || hasDualLicensure
        ? 4
        : 3;
  const compScore = hasCompRisk ? 2 : hasComp ? 4 : 3;
  const retentionScore = hasRetentionRisk
    ? 2
    : hasCommuteBurnout && !hasAdminCaseloadProbe
      ? 3
      : hasRetention
        ? 4
        : 3;

  const categories: RubricCategoryScore[] = [
    {
      category: "clinical",
      label: "Clinical Competence (ABA/BIPs)",
      score: clinicalScore,
      confidence: hasClinical ? "High" : "Low",
      confidencePct: hasClinicalStrong ? 94 : hasClinical ? 84 : 42,
      evidence: hasClinical
        ? "Cited function-based FBA/BIP methodology, data-driven plan revisions, and caregiver collaboration."
        : "Limited clinical methodology captured so far — probe on FBA/BIP modification.",
      evidenceSnippet: extractVerbatimSnippet(
        transcript,
        /(fba|bip|iisca|abc|assent|fct|aggression|vb-mapp|caregiver)/i
      ),
    },
    {
      category: "supervision",
      label: "RBT Supervision & Leadership",
      score: supervisionScore,
      confidence: hasSupervision ? "High" : "Low",
      confidencePct: hasSupervision ? 91 : 45,
      evidence: hasSupervision
        ? "Described structured RBT coaching (BST/IOA) and active fidelity & retention habits."
        : "Supervision style not yet detailed — ask for a concrete RBT coaching example.",
      evidenceSnippet: extractVerbatimSnippet(transcript, /(rbt|bst|ioa|supervis|coach|retention)/i),
    },
    {
      category: "territory",
      label: "Territory & Setting Fit",
      score: territoryScore,
      confidence: hasTerritory || hasCommuteBurnout ? "High" : "Medium",
      confidencePct: hasCommuteBurnout ? 89 : hasTerritory ? 83 : 52,
      evidence: hasCommuteBurnout
        ? "Flagged prior 40–45 min home-visit commute fatigue; strong fit ONLY if kept within clustered <=15 mi radius."
        : hasTerritory
          ? `Aligned with clustered ${candidate.city}, ${candidate.state} hybrid routing (~${candidate.estimatedDriveMiles} mi).`
          : "Territory & cancellation backup workflow still needs verification.",
      evidenceSnippet: extractVerbatimSnippet(
        transcript,
        /(45-minute|45 minute|40 miles|commute|radius|hybrid|dual|ri lba|ma laba|cancel)/i
      ),
    },
    {
      category: "compensation",
      label: "Comp & Schedule Alignment",
      score: compScore,
      confidence: hasComp || hasCompRisk ? "High" : "Medium",
      confidencePct: hasComp ? 86 : 50,
      evidence: hasCompRisk
        ? "Compensation or peak-hour availability may sit outside our target comp band."
        : hasComp
          ? "Aligned with $80k–$100k FT / $50–$80/hr PT band and 25–30 billable hr/wk target."
          : "Confirm exact billable expectation and 3–6:30 p.m. after-school coverage.",
      evidenceSnippet: extractVerbatimSnippet(
        transcript,
        /(80|90|92|95|100|sign-on|billable|full-time|part-time|after-school|8 a\.m\.)/i
      ),
    },
    {
      category: "retention",
      label: "Retention Signals",
      score: retentionScore,
      confidence: hasRetention || hasAdminCaseloadProbe ? "High" : "Low",
      confidencePct: hasRetention || hasAdminCaseloadProbe ? 82 : 46,
      evidence: hasAdminCaseloadProbe
        ? "Asked candid, healthy questions about caseload caps and administrative authorization support — clear retention lever."
        : hasRetention
          ? "Articulated clear long-term clinical goals and realistic caseload expectations."
          : "Probe prior departure drivers and 18-month career goals.",
      evidenceSnippet: extractVerbatimSnippet(
        transcript,
        /(caseload cap|admin|burnout|2\+ year|stay|long-term|left my last)/i
      ),
    },
  ];

  const detectedStrengths: string[] = [];
  if (clinicalScore >= 4)
    detectedStrengths.push("Strong function-based FBA/BIP & assent-based clinical reasoning.");
  if (supervisionScore >= 4)
    detectedStrengths.push("Proactive RBT leadership using BST, live modeling, and IOA fidelity checks.");
  if (hasDualLicensure || (candidate.riLba && candidate.maLaba))
    detectedStrengths.push("Dual RI LBA + MA LABA readiness enables rapid 14-day speed-to-bill.");
  if (compScore >= 4)
    detectedStrengths.push("Aligned with our comp band and flexible 8 a.m.–7 p.m. model.");
  if (detectedStrengths.length === 0) {
    detectedStrengths.push("Baseline rapport established; capture more clinical notes to surface evidence.");
  }

  const detectedRedFlags: string[] = [];
  if (hasCommuteBurnout)
    detectedRedFlags.push(
      "Commute Burnout Risk: Candidate flagged 45-min home-visit drives as a primary departure trigger."
    );
  if (hasAdminCaseloadProbe)
    detectedRedFlags.push(
      "Operational Expectation: Candidate requires clarity on caseload caps (10–12 clients) and intake/auth admin support."
    );
  if (hasTerritoryRisk)
    detectedRedFlags.push("Setting Rigidity: Possible resistance to in-home or community visits.");
  if (hasCompRisk)
    detectedRedFlags.push("Comp/Schedule Mismatch: Expectations may fall outside $80k–$100k FT or peak afternoon coverage.");
  if (hasRetentionRisk)
    detectedRedFlags.push("Short-Tenure Risk: Validate commitment beyond the $10k sign-on bonus.");

  const taggedProbes: TaggedFollowUpProbe[] = [];
  if (hasCommuteBurnout) {
    taggedProbes.push({
      tag: "Verify Red Flag",
      question: `If we cap your ${candidate.city} territory at a 12–15 mile clustered radius with 2 center days + 3 clustered home/school days, does that fully solve the commute fatigue you hit before?`,
      reason: "Directly de-risks the 45-minute home-visit burnout trigger surfaced in the transcript.",
    });
  }
  if (hasAdminCaseloadProbe) {
    taggedProbes.push({
      tag: "Close Candidate",
      question:
        "Share our dedicated Intake & Authorization Coordinator workflow and 10–12 client caseload cap — then ask: 'How does that compare to the admin load you carried last year?'",
      reason: "Converts their candid caseload/admin question into a strong closing advantage.",
    });
  }
  if (!hasSupervision) {
    taggedProbes.push({
      tag: "Dig Deeper",
      question:
        "Walk me through your exact BST steps when an RBT's treatment integrity drops below 80% during a high-intensity behavior block.",
      reason: "Supervision evidence is still light — verify hands-on coaching vs. passive oversight.",
    });
  }
  if (!hasComp) {
    taggedProbes.push({
      tag: "Dig Deeper",
      question:
        "Confirm comfort with 26–28 billable hrs/wk FT (or 18–22 hrs/wk PT) and peak 3:00–6:30 p.m. after-school coverage.",
      reason: "Locks in schedule & reimbursement unit economics before partner debrief.",
    });
  }
  if (taggedProbes.length < 3) {
    taggedProbes.push({
      tag: "Close Candidate",
      question:
        "What would make you look back 12 months from now and say joining our team was the best clinical move of your career?",
      reason: "Anchors long-term retention motivation and surfaces offer-closing levers.",
    });
  }

  return {
    categories,
    detectedStrengths,
    detectedRedFlags,
    suggestedFollowUps: taggedProbes.slice(0, 3).map((p) => p.question),
    taggedProbes: taggedProbes.slice(0, 3),
    talkRatio,
    greenFlagCount: detectedStrengths.length,
    riskSignalCount: detectedRedFlags.length,
    gradedAt: new Date().toISOString(),
    mode: "demo",
  };
}

export async function generatePostInterviewScorecard(
  candidate: Candidate,
  transcript: string,
  rubric: LiveRubricSnapshot,
  overrides: Record<string, OverrideEntry>
): Promise<PostInterviewScorecard> {
  const effectiveCategories = rubric.categories.map((c) => {
    const ov = overrides[c.category];
    return {
      ...c,
      score: ov ? ov.overriddenScore : c.score,
    };
  });

  const avgScore5 =
    effectiveCategories.reduce((sum, c) => sum + c.score, 0) /
    Math.max(1, effectiveCategories.length);
  const overallScore = Math.round((avgScore5 / 5) * 100);

  const recommendation: PostInterviewScorecard["recommendation"] =
    overallScore >= 86
      ? "Strong Hire"
      : overallScore >= 74
        ? "Hire"
        : overallScore >= 60
          ? "Hold"
          : "Pass";

  const predicted12MoRetentionPct = Math.min(96, Math.max(48, Math.round(overallScore * 0.98 + 4)));
  const isDual = candidate.riLba && candidate.maLaba;
  const recommendedCompPackage =
    candidate.employmentPreference === "Part-Time"
      ? `${candidate.expectedComp || "$66/hr"} Part-Time (18–22 billable hrs/wk, no sign-on exposure)`
      : `${candidate.expectedComp || "$92,000/yr"} Full-Time + $10,000 Sign-On Bonus (50% at Day 90, 50% at Month 12)`;

  const prompt = `You are the Clinical Hiring Partner at an RI & MA ABA therapy practice.
Generate a concise 1-page Partner Decision Memo in strict JSON for ${candidate.firstName} ${candidate.lastName} (${candidate.credentials}, ${candidate.city}, ${candidate.state}, expected ${candidate.expectedComp}, ${candidate.employmentPreference}).

Effective 1-5 Rubric Scores (including recruiter overrides):
${JSON.stringify(effectiveCategories)}

Overall Computed Score: ${overallScore}/100 (${recommendation})
Transcript excerpt: ${transcript.slice(0, 1500)}

Return strict JSON:
{
  "overallScore": ${overallScore},
  "recommendation": "${recommendation}",
  "predicted12MoRetentionPct": ${predicted12MoRetentionPct},
  "recommendedCompPackage": "${recommendedCompPackage}",
  "predictedTenureTier": "...",
  "costEffectivenessTier": "...",
  "compBandFit": "...",
  "executiveSummary": "...",
  "keyStrengths": ["...", "..."],
  "keyRisks": ["...", "..."],
  "risksWithMitigations": [
    { "risk": "...", "mitigation": "..." }
  ],
  "onboardingPlan": [
    { "phase": "Days 1–30: Credentialing & Clustered Launch", "focus": "..." },
    { "phase": "Days 31–60: Supervision & Utilization Ramp", "focus": "..." },
    { "phase": "Days 61–90: Full Caseload & Retention Check-In", "focus": "..." }
  ]
}`;

  const aiCard = await generateJsonWithGemini<
    Omit<PostInterviewScorecard, "generatedAt" | "mode">
  >(prompt);
  if (aiCard?.executiveSummary && Array.isArray(aiCard.onboardingPlan)) {
    return {
      ...aiCard,
      overallScore,
      recommendation,
      predicted12MoRetentionPct: aiCard.predicted12MoRetentionPct ?? predicted12MoRetentionPct,
      recommendedCompPackage: aiCard.recommendedCompPackage || recommendedCompPackage,
      generatedAt: new Date().toISOString(),
      mode: "live-ai",
    };
  }

  const predictedTenureTier =
    overallScore >= 82
      ? "Top Quartile (30–40+ months projected)"
      : overallScore >= 68
        ? "Core Performer (18–28 months projected)"
        : "Retention Watch (<12 months risk)";

  const costEffectivenessTier =
    overallScore >= 80 && candidate.estimatedDriveMiles <= 18
      ? "High Efficiency (~$68–$72/billable hr)"
      : overallScore >= 65
        ? "Balanced (~$74–$79/billable hr)"
        : "Watch (>$85/billable hr risk)";

  const compBandFit =
    candidate.employmentPreference === "Part-Time"
      ? `Aligned with PT Band ($50–$80/hr) — Target: ${candidate.expectedComp}`
      : `Aligned with FT Band ($80k–$100k/yr + $10k sign-on) — Target: ${candidate.expectedComp}`;

  const risksWithMitigations =
    rubric.detectedRedFlags.length > 0
      ? rubric.detectedRedFlags.map((risk) => ({
          risk,
          mitigation: /commute|drive|45/i.test(risk)
            ? `Lock initial caseload strictly within <=14 miles of ${candidate.city} using 2 Center days + 3 clustered Home/School days.`
            : /caseload|admin/i.test(risk)
              ? "Assign dedicated Intake/Auth Coordinator on Day 1 and commit in writing to 10–12 client caseload cap."
              : "Pair with Senior Clinical Director for bi-weekly 30-60-90 ramp calibration.",
        }))
      : [
          {
            risk: "Early caseload ramp pacing during payer credentialing.",
            mitigation: `Leverage ${isDual ? "dual RI+MA payer panels" : `${candidate.state} primary panel`} for rapid 14-day initial billable start.`,
          },
        ];

  return {
    overallScore,
    recommendation,
    predicted12MoRetentionPct,
    recommendedCompPackage,
    predictedTenureTier,
    costEffectivenessTier,
    compBandFit,
    executiveSummary: `${candidate.firstName} ${candidate.lastName} (${candidate.credentials}) earned ${overallScore}/100 (${recommendation}) across our 5-pillar clinical and operational rubric. ${
      isDual
        ? "Dual RI LBA + MA LABA licensure enables ~14-day cross-border billing with MassHealth, BCBS MA/RI, and Optum."
        : `Active ${candidate.riLba ? "RI LBA" : "MA LABA"} licensure supports fast ramp in ${candidate.state}.`
    } Projected 12-month retention is ${predicted12MoRetentionPct}% provided territory radius stays clustered under 15 miles.`,
    keyStrengths:
      rubric.detectedStrengths.length > 0
        ? rubric.detectedStrengths
        : ["Demonstrated solid clinical competence and RBT coaching mindset."],
    keyRisks: risksWithMitigations.map((r) => r.risk),
    risksWithMitigations,
    onboardingPlan: [
      {
        phase: "Days 1–30: Credentialing & Clustered Launch",
        focus: `Finalize payer enrollment (${isDual ? "BCBS RI, NHP RI, MassHealth, BCBS MA, Optum" : `${candidate.state} core payers`}), pair with Intake/Auth Coordinator, and launch 4–6 clients within ${Math.min(14, candidate.estimatedDriveMiles)} miles of ${candidate.city}.`,
      },
      {
        phase: "Days 31–60: Supervision & Utilization Ramp",
        focus: "Ramp to 24–26 billable hrs/wk with weekly BST/IOA calibration on assigned RBTs and caregiver generalization reviews.",
      },
      {
        phase: "Days 61–90: Full Caseload & Retention Check-In",
        focus: "Stabilize 26–28 billable hrs/wk FT (or target PT hours), audit drive radius & admin load, and trigger Day-90 $5,000 sign-on milestone.",
      },
    ],
    generatedAt: new Date().toISOString(),
    mode: "demo",
  };
}
