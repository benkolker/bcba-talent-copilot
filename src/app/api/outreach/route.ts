import { NextRequest, NextResponse } from "next/server";
import { generateOutreachSequence } from "@/lib/ai";
import {
  createOutreachMessage,
  getCandidateById,
  listOutreachMessages,
  listTimelineEvents,
  updateOutreachStatus,
} from "@/lib/db";
import type { OutreachAngle } from "@/lib/types";

const DAILY_SEND_CAP = 25;

export async function GET() {
  const messages = listOutreachMessages();
  const todayStr = new Date().toISOString().slice(0, 10);
  const sentToday = messages.filter(
    (m) => m.status === "Sent" && m.sentAt && m.sentAt.startsWith(todayStr)
  ).length;
  const timeline = listTimelineEvents();

  return NextResponse.json({
    messages,
    dailyCap: DAILY_SEND_CAP,
    sentToday,
    timeline,
  });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const candidateIds: string[] = Array.isArray(body.candidateIds)
      ? body.candidateIds
      : body.candidateId
        ? [body.candidateId]
        : [];

    if (candidateIds.length === 0) {
      return NextResponse.json(
        { error: "Select at least one candidate to generate outreach." },
        { status: 400 }
      );
    }

    const angle: OutreachAngle = body.angle || "low-burnout";
    const created = [];
    let mode: "live-ai" | "demo" = "demo";

    for (const cid of candidateIds) {
      const candidate = getCandidateById(cid);
      if (!candidate) continue;

      const drafts = await generateOutreachSequence(candidate, angle);
      mode = drafts.mode;

      created.push(
        createOutreachMessage({
          candidateId: candidate.id,
          channel: "Email",
          subject: drafts.email.subject,
          body: drafts.email.body,
        })
      );
      created.push(
        createOutreachMessage({
          candidateId: candidate.id,
          channel: "LinkedIn DM",
          subject: drafts.linkedin.subject,
          body: drafts.linkedin.body,
        })
      );
      created.push(
        createOutreachMessage({
          candidateId: candidate.id,
          channel: "Opt-In SMS",
          subject: drafts.sms.subject,
          body: drafts.sms.body,
        })
      );
    }

    return NextResponse.json({
      createdCount: created.length,
      mode,
      messages: listOutreachMessages(),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to generate outreach" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();
    const { id, status, subject, messageBody } = body;

    if (!id || !status) {
      return NextResponse.json({ error: "id and status are required" }, { status: 400 });
    }

    if (status === "Sent") {
      const messages = listOutreachMessages();
      const todayStr = new Date().toISOString().slice(0, 10);
      const sentToday = messages.filter(
        (m) => m.status === "Sent" && m.sentAt && m.sentAt.startsWith(todayStr)
      ).length;
      if (sentToday >= DAILY_SEND_CAP) {
        return NextResponse.json(
          { error: `Daily send-rate cap (${DAILY_SEND_CAP}/day) reached to protect domain reputation.` },
          { status: 429 }
        );
      }
    }

    const updated = updateOutreachStatus(id, status, subject, messageBody);
    if (!updated) {
      return NextResponse.json({ error: "Outreach message not found" }, { status: 404 });
    }

    return NextResponse.json({
      message: updated,
      messages: listOutreachMessages(),
      timeline: listTimelineEvents(),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update message" },
      { status: 400 }
    );
  }
}
