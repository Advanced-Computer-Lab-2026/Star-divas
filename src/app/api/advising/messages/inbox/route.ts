/**
 * File overview: GET /api/advising/messages/inbox
 * Returns live, term-scoped advising chat threads for the signed-in Advisor's
 * currently assigned advising students, strictly preserving per-assignment
 * episode privacy boundaries.
 */
import { NextResponse } from "next/server";
import { Types } from "mongoose";
import { connectToDatabase, getDatabase } from "@/lib/db";
import { getAuthenticatedActor } from "@/lib/auth";
import { AdvisingMessage } from "@/models/AdvisingMessage";
import { User } from "@/models/User";
import { isRemovedAdvisor, REMOVED_ADVISOR_MESSAGE } from "@/services/advisor.errors";
import { formatSeason } from "@/utils/format.utils";

export const runtime = "nodejs";

export interface AdvisorChatInboxThread {
  studentId: string;
  studentName: string;
  termId: string;
  termLabel: string;
  lastMessageText: string;
  lastSenderRole: "advisingStudent" | "advisor";
  lastMessageAt: string;
  messageCount: number;
  awaitingReply: boolean;
}

export interface AdvisorChatInboxResponse {
  threads: AdvisorChatInboxThread[];
  awaitingReplyCount: number;
}

function activeAssignmentStart(
  advisorId: string,
  history?: Array<{ advisorId: Types.ObjectId | string; assignedAt: Date; unassignedAt?: Date | null }>,
): Date | null {
  if (!Array.isArray(history) || history.length === 0) return null;
  const open = history
    .filter((row) => String(row.advisorId) === advisorId && !row.unassignedAt)
    .sort((a, b) => new Date(b.assignedAt).getTime() - new Date(a.assignedAt).getTime());
  return open[0]?.assignedAt ? new Date(open[0].assignedAt) : null;
}

export async function GET(request: Request) {
  try {
    const actor = await getAuthenticatedActor(request);
    if (!actor || actor.accountStatus !== "active") {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }
    if (actor.role !== "advisor") {
      return NextResponse.json(
        { error: "Only active Advisors can view the advisor chat inbox." },
        { status: 403 },
      );
    }
    if (isRemovedAdvisor(actor)) {
      return NextResponse.json({ error: REMOVED_ADVISOR_MESSAGE }, { status: 403 });
    }

    await connectToDatabase();
    const advisorObjectId = new Types.ObjectId(String(actor._id));
    const advisorIdStr = advisorObjectId.toString();

    const students = await User.find({
      role: "advisingStudent",
      accountStatus: "active",
      assignedAdvisorId: advisorObjectId,
    })
      .select("_id studentId fullName advisorHistory")
      .lean()
      .exec();

    if (students.length === 0) {
      return NextResponse.json({
        success: true,
        data: { threads: [], awaitingReplyCount: 0 } satisfies AdvisorChatInboxResponse,
      });
    }

    const studentById = new Map<
      string,
      { studentId: string; fullName: string; episodeStartMs: number | null }
    >();
    const studentObjectIds: Types.ObjectId[] = [];

    for (const student of students) {
      if (!student.studentId) continue;
      const idStr = String(student._id);
      const episodeStart = activeAssignmentStart(advisorIdStr, student.advisorHistory);
      studentById.set(idStr, {
        studentId: student.studentId,
        fullName: student.fullName,
        episodeStartMs: episodeStart ? episodeStart.getTime() : null,
      });
      studentObjectIds.push(new Types.ObjectId(idStr));
    }

    if (studentObjectIds.length === 0) {
      return NextResponse.json({
        success: true,
        data: { threads: [], awaitingReplyCount: 0 } satisfies AdvisorChatInboxResponse,
      });
    }

    const [messages, db] = await Promise.all([
      AdvisingMessage.find({
        advisorId: advisorObjectId,
        studentUserId: { $in: studentObjectIds },
      })
        .select("studentUserId termId assignmentStartedAt senderRole text createdAt")
        .sort({ createdAt: -1, _id: -1 })
        .lean()
        .exec(),
      getDatabase(),
    ]);

    const termIds = [...new Set(messages.map((m) => String(m.termId)))].map(
      (id) => new Types.ObjectId(id),
    );
    const terms = termIds.length
      ? await db
          .collection<{ _id: Types.ObjectId; season: string; academicYear: string }>("terms")
          .find({ _id: { $in: termIds } }, { projection: { season: 1, academicYear: 1 } })
          .toArray()
      : [];
    const termLabelById = new Map(
      terms.map((t) => [String(t._id), `${formatSeason(t.season)} ${t.academicYear}`]),
    );

    const grouped = new Map<string, AdvisorChatInboxThread>();

    for (const msg of messages) {
      const studentUserId = String(msg.studentUserId);
      const studentInfo = studentById.get(studentUserId);
      if (!studentInfo) continue;

      // Enforce per-assignment episode boundary: only show messages from the current assignment
      const msgEpisodeMs = msg.assignmentStartedAt
        ? new Date(msg.assignmentStartedAt).getTime()
        : null;
      if (msgEpisodeMs !== studentInfo.episodeStartMs) {
        continue;
      }

      const termId = String(msg.termId);
      const key = `${studentUserId}:${termId}`;
      const existing = grouped.get(key);
      if (!existing) {
        const senderRole = msg.senderRole as "advisingStudent" | "advisor";
        grouped.set(key, {
          studentId: studentInfo.studentId,
          studentName: studentInfo.fullName,
          termId,
          termLabel: termLabelById.get(termId) ?? "Academic term",
          lastMessageText: msg.text,
          lastSenderRole: senderRole,
          lastMessageAt: new Date(msg.createdAt).toISOString(),
          messageCount: 1,
          awaitingReply: senderRole === "advisingStudent",
        });
      } else {
        existing.messageCount += 1;
      }
    }

    const threads = [...grouped.values()].sort((a, b) =>
      b.lastMessageAt.localeCompare(a.lastMessageAt),
    );
    const awaitingReplyCount = threads.filter((t) => t.awaitingReply).length;

    return NextResponse.json({
      success: true,
      data: { threads, awaitingReplyCount } satisfies AdvisorChatInboxResponse,
    });
  } catch (error) {
    console.error("Advisor chat inbox API error:", error);
    return NextResponse.json({ error: "Unable to load advisor chat inbox." }, { status: 500 });
  }
}
