import { NextRequest, NextResponse } from "next/server";
import {
  generateInterviewPrepGuide,
  generatePostInterviewScorecard,
  gradeLiveInterviewSnapshot,
} from "@/lib/ai";
import {
  addTimelineEvent,
  getCandidateById,
  getInterviewByCandidateId,
  getScoringWeights,
  listHistoricalBcbas,
  upsertInterview,
} from "@/lib/db";
import { scoreCandidate } from "@/lib/scoring";
import type { OverrideEntry } from "@/lib/types";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const candidate = getCandidateById(id);
  if (!candidate) {
    return NextResponse.json({ error: "Candidate not found" }, { status: 404 });
  }

  let interview = getInterviewByCandidateId(id);
  if (!interview || interview.prepGuide.length === 0) {
    const generated = await generateInterviewPrepGuide(candidate);
    interview = upsertInterview(id, {
      status: interview?.status || "Scheduled",
      prepGuide: generated.questions,
    });
  }

  const historical = listHistoricalBcbas();
  const weights = getScoringWeights();

  return NextResponse.json({
    candidate: {
      ...candidate,
      score: scoreCandidate(candidate, historical, weights),
    },
    interview,
  });
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const candidate = getCandidateById(id);
  if (!candidate) {
    return NextResponse.json({ error: "Candidate not found" }, { status: 404 });
  }

  const body = await request.json();
  const action = String(body.action || "");

  if (action === "regenerate_prep") {
    const generated = await generateInterviewPrepGuide(candidate);
    const interview = upsertInterview(id, {
      prepGuide: generated.questions,
    });
    return NextResponse.json({ interview, mode: generated.mode });
  }

  if (action === "save_transcript") {
    const interview = upsertInterview(id, {
      status: "In Progress",
      liveTranscript: String(body.transcript || ""),
    });
    return NextResponse.json({ interview });
  }

  if (action === "grade_live") {
    const transcript = String(body.transcript || "");
    const rubric = await gradeLiveInterviewSnapshot(candidate, transcript);
    const interview = upsertInterview(id, {
      status: "In Progress",
      liveTranscript: transcript,
      liveRubric: rubric,
    });
    return NextResponse.json({ interview, rubric });
  }

  if (action === "generate_scorecard") {
    let interview = getInterviewByCandidateId(id);
    const transcript = String(body.transcript ?? interview?.liveTranscript ?? "");
    let rubric = interview?.liveRubric ?? null;
    if (!rubric) {
      rubric = await gradeLiveInterviewSnapshot(candidate, transcript);
    }
    const overrides = interview?.overrides || {};
    const scorecard = await generatePostInterviewScorecard(
      candidate,
      transcript,
      rubric,
      overrides
    );
    interview = upsertInterview(id, {
      status: "Completed",
      liveTranscript: transcript,
      liveRubric: rubric,
      scorecard,
    });
    addTimelineEvent(
      id,
      "Interview Scorecard Generated",
      `Final score: ${scorecard.overallScore}/100 — Recommendation: ${scorecard.recommendation}.`
    );
    return NextResponse.json({ interview, scorecard });
  }

  if (action === "set_override") {
    const existing = getInterviewByCandidateId(id);
    if (!existing) {
      return NextResponse.json({ error: "Interview record not found" }, { status: 404 });
    }
    const entry: OverrideEntry = {
      category: String(body.category),
      originalScore: Number(body.originalScore),
      overriddenScore: Math.max(1, Math.min(5, Number(body.overriddenScore))),
      reason: String(body.reason || "Recruiter clinical judgment override"),
      recruiterName: String(body.recruiterName || "Hiring Partner"),
      timestamp: new Date().toISOString(),
    };
    const overrides = { ...existing.overrides, [entry.category]: entry };

    // Recompute scorecard if one already exists
    let scorecard = existing.scorecard;
    if (scorecard && existing.liveRubric) {
      scorecard = await generatePostInterviewScorecard(
        candidate,
        existing.liveTranscript,
        existing.liveRubric,
        overrides
      );
    }

    const interview = upsertInterview(id, { overrides, scorecard });
    addTimelineEvent(
      id,
      "Recruiter Score Override",
      `Overrode ${entry.category} score from ${entry.originalScore}/5 to ${entry.overriddenScore}/5 (${entry.reason}).`
    );
    return NextResponse.json({ interview });
  }

  if (action === "clear_override") {
    const existing = getInterviewByCandidateId(id);
    if (!existing) {
      return NextResponse.json({ error: "Interview record not found" }, { status: 404 });
    }
    const overrides = { ...existing.overrides };
    delete overrides[String(body.category)];

    let scorecard = existing.scorecard;
    if (scorecard && existing.liveRubric) {
      scorecard = await generatePostInterviewScorecard(
        candidate,
        existing.liveTranscript,
        existing.liveRubric,
        overrides
      );
    }

    const interview = upsertInterview(id, { overrides, scorecard });
    return NextResponse.json({ interview });
  }

  return NextResponse.json({ error: `Unknown action: ${action}` }, { status: 400 });
}
