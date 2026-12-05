import "server-only";
import { Types, type ClientSession } from "mongoose";
import { connectToDatabase, getDatabase } from "@/lib/db";
import { AdvisingMessage } from "@/models/AdvisingMessage";
import { User, type IUserDocument } from "@/models/User";
import type {
  ChatAccount, ChatRepositoryPort, ChatStore, ChatStoredMessage, ChatTermRecord,
} from "@/types/advisingChat.types";

type AccountProjection = Pick<IUserDocument,
  "fullName" | "role" | "accountStatus" | "studentId" | "assignedAdvisorId" | "advisorHistory" | "inAdvisingSystem">;

const accountFields = "_id fullName role accountStatus studentId assignedAdvisorId advisorHistory inAdvisingSystem";
const oid = (id: string) => new Types.ObjectId(id);
const assignmentDate = (value: string | null) => value === null ? null : new Date(value);

function accountDto(account: (AccountProjection & { _id: unknown }) | null): ChatAccount | null {
  return account && {
    id: String(account._id), name: account.fullName, role: account.role, accountStatus: account.accountStatus,
    studentId: account.studentId, inAdvisingSystem: account.inAdvisingSystem,
    advisorId: account.assignedAdvisorId?.toString(),
    assignments: account.advisorHistory?.map((row) => ({
      advisorId: String(row.advisorId),
      assignedAt: new Date(row.assignedAt).toISOString(),
      unassignedAt: row.unassignedAt ? new Date(row.unassignedAt).toISOString() : null,
    })),
  };
}

function messageDto(message: {
  _id: Types.ObjectId; senderId: Types.ObjectId; senderName: string;
  senderRole: ChatStoredMessage["senderRole"]; text: string; createdAt: Date;
}): ChatStoredMessage {
  return { id: String(message._id), senderId: String(message.senderId), senderName: message.senderName,
    senderRole: message.senderRole, text: message.text, createdAt: message.createdAt.toISOString() };
}

function dateOnly(value: string | Date): string {
  return value instanceof Date ? value.toISOString().slice(0, 10) : value.slice(0, 10);
}

class MongoChatStore implements ChatStore {
  constructor(private readonly session: ClientSession) {}

  async findAccount(id: string) {
    return accountDto(await User.findById(id).select(accountFields).session(this.session).lean().exec());
  }

  async findStudent(studentId: string) {
    return accountDto(await User.findOne({ studentId, role: "advisingStudent" })
      .select(accountFields).session(this.session).lean().exec());
  }

  async listTerms(): Promise<ChatTermRecord[]> {
    const db = await getDatabase();
    const rows = await db.collection<Pick<ChatTermRecord, "academicYear" | "season">
      & { _id: Types.ObjectId; termStart: Date | string; termEnd: Date | string }>("terms")
      .find({}, { session: this.session, projection: { academicYear: 1, season: 1, termStart: 1, termEnd: 1 } })
      .toArray();
    return rows.map(({ _id, academicYear, season, termStart, termEnd }) =>
      ({ id: String(_id), academicYear, season, start: dateOnly(termStart), end: dateOnly(termEnd) }));
  }

  async listMessages(
    { studentUserId, termId, assignment }: Parameters<ChatStore["listMessages"]>[0],
    { before, after, limit }: Parameters<ChatStore["listMessages"]>[1],
  ) {
    const scope = {
      studentUserId: oid(studentUserId), termId: oid(termId),
      ...(assignment ? { advisorId: oid(assignment.advisorId), assignmentStartedAt: assignmentDate(assignment.assignedAt) } : {}),
    };
    const cursor = before ?? after;
    const anchor = cursor ? await AdvisingMessage.findOne({ ...scope, _id: oid(cursor) })
      .select("_id createdAt").session(this.session).lean().exec() : null;
    if (cursor && !anchor) return null;

    const cmp = after ? "$gt" : "$lt";
    const filter = anchor ? {
      ...scope,
      $or: [
        { createdAt: { [cmp]: anchor.createdAt } },
        { createdAt: anchor.createdAt, _id: { [cmp]: anchor._id } },
      ],
    } : scope;
    const direction = after ? 1 : -1;
    const rows = await AdvisingMessage.find(filter).sort({ createdAt: direction, _id: direction })
      .limit(limit + 1).session(this.session).lean().exec();
    const hasMore = rows.length > limit;
    const page = rows.slice(0, limit);
    return {
      olderCursor: !after && hasMore ? String(page.at(-1)!._id) : null,
      hasNewer: !!after && hasMore,
      messages: (after ? page : page.reverse()).map(messageDto),
    };
  }

  async insertMessage({ studentUserId, termId, assignment, sender, text }: Parameters<ChatStore["insertMessage"]>[0]) {
    // Both account writes participate in the transaction. This serializes chat sends with
    // assignment changes, membership removal and account deactivation on these same documents.
    const touch = { $inc: { advisorRevision: 1 } };
    const options = { session: this.session, timestamps: false };
    const advisor = await User.updateOne({
      _id: assignment.advisorId, role: "advisor", accountStatus: "active", inAdvisingSystem: true,
    }, touch, options).exec();
    if (advisor.matchedCount !== 1) return null;
    const student = await User.updateOne({
      _id: studentUserId, role: "advisingStudent", accountStatus: "active", assignedAdvisorId: assignment.advisorId,
    }, touch, options).exec();
    if (student.matchedCount !== 1) return null;
    const [message] = await AdvisingMessage.create([{
      studentUserId, termId, advisorId: assignment.advisorId, assignmentStartedAt: assignmentDate(assignment.assignedAt),
      senderId: sender.id, senderName: sender.name, senderRole: sender.role, text, createdAt: new Date(),
    }], { session: this.session });
    return messageDto(message);
  }
}

export class AdvisingChatRepository implements ChatRepositoryPort {
  private publication: Promise<void> | undefined;

  preparePublication() {
    // Only an eligible send provisions indexes; reading an empty thread is nonmutating.
    this.publication ??= AdvisingMessage.createIndexes().then(() => undefined).catch((error: unknown) => {
      this.publication = undefined;
      throw error;
    });
    return this.publication;
  }

  async snapshot<T>(operation: (store: ChatStore) => Promise<T>): Promise<T> {
    const connection = await connectToDatabase();
    const session = await connection.startSession();
    try {
      return await session.withTransaction(() => operation(new MongoChatStore(session)), {
        readConcern: { level: "snapshot" }, writeConcern: { w: "majority" },
      });
    } finally {
      await session.endSession();
    }
  }
}
