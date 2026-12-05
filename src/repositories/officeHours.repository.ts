import "server-only";
import { Types, type ClientSession } from "mongoose";
import { connectToDatabase } from "@/lib/db";
import { AdvisorAvailability, type AdvisorAvailabilityDocument } from "@/models/AdvisorAvailability";
import { AdvisingAppointment, type AdvisingAppointmentDocument } from "@/models/AdvisingAppointment";
import { Term, type ITermDocument } from "@/models/Term";
import { User } from "@/models/User";
import { UserProfile } from "@/models/UserProfile";
import { notificationRepository } from "@/repositories/notification.repository";
import { OfficeHoursConflict } from "@/services/officeHours.errors";
import type {
  BookingAccount, BookingAppointment, BookingSlot, BookingTerm,
  OfficeHoursReader, OfficeHoursRepositoryPort, OfficeHoursWriter,
} from "@/types/officeHours.types";
import { dateOnlyToUtcDate } from "@/utils/termDates";

type WithId<T> = T & { _id: Types.ObjectId };
const accountFields = "_id role accountStatus inAdvisingSystem assignedAdvisorId fullName email";
const oid = (id: string) => new Types.ObjectId(id);

function termDto(row: Pick<ITermDocument, "academicYear" | "season" | "termStart" | "termEnd"> & { _id: unknown }): BookingTerm {
  return {
    id: String(row._id),
    label: `${row.season} ${row.academicYear}`,
    start: new Date(row.termStart).toISOString().slice(0, 10),
    end: new Date(row.termEnd).toISOString().slice(0, 10),
  };
}

function slotDto(row: WithId<AdvisorAvailabilityDocument>): BookingSlot {
  const { startAt, endAt, status } = row;
  return { id: String(row._id), advisorId: String(row.advisorId), termId: String(row.termId), startAt, endAt, status };
}

function appointmentDto(row: WithId<AdvisingAppointmentDocument>): BookingAppointment {
  const { startAt, endAt, status, version, studentName, advisorName } = row;
  return {
    id: String(row._id), studentId: String(row.studentId), advisorId: String(row.advisorId),
    termId: String(row.termId), slotId: String(row.slotId), startAt, endAt, status, version, studentName, advisorName,
  };
}

function hasDuplicateIndex(error: unknown, index: string): boolean {
  return error instanceof Error && "code" in error && error.code === 11000 && error.message.includes(`index: ${index} `);
}

type NotificationWriter = Pick<typeof notificationRepository, "preparePublication" | "publishOnce">;

function reader(session: ClientSession | null): OfficeHoursReader {
  return {
    async account(id) {
      const row = await User.findById(id).select(accountFields).session(session).lean().exec();
      return row ? {
        id: String(row._id), role: row.role, name: row.fullName, email: row.email,
        accountStatus: row.accountStatus, inAdvisingSystem: row.inAdvisingSystem === true,
        assignedAdvisorId: row.assignedAdvisorId ? String(row.assignedAdvisorId) : null,
      } : null;
    },
    async room(advisorId) {
      const profile = await UserProfile.findOne({ userId: advisorId }).select("roomNumber").session(session).lean().exec();
      return profile?.roomNumber || null;
    },
    async terms(from) {
      const rows = await Term.find({ termEnd: { $gte: dateOnlyToUtcDate(from) } }).select("academicYear season termStart termEnd")
        .sort({ termStart: 1, _id: 1 }).session(session).lean().exec();
      return rows.map(termDto);
    },
    async term(id) {
      const row = await Term.findById(id).select("academicYear season termStart termEnd").session(session).lean().exec();
      return row ? termDto(row) : null;
    },
    async slots(advisorId, now, onlyOpen, termId) {
      const rows = await AdvisorAvailability.find({
        advisorId, startAt: { $gt: now }, status: onlyOpen ? "open" : { $in: ["open", "booked"] },
        ...(termId ? { termId } : {}),
      }).sort({ startAt: 1, _id: 1 }).session(session).lean().exec();
      return rows.map(slotDto);
    },
    async appointments(actor, termId) {
      const ownerFilter = actor.role === "advisor" ? { advisorId: actor.id } : { studentId: actor.id };
      const rows = await AdvisingAppointment.find({ ...ownerFilter, ...(termId ? { termId } : {}) })
        .sort({ startAt: -1, _id: -1 }).session(session).lean().exec();
      return rows.map(appointmentDto);
    },
  };
}

function writer(session: ClientSession, notifications: NotificationWriter): OfficeHoursWriter {
  return {
    ...reader(session),
    async lockAccount(account: BookingAccount) {
      // This write hits the same document as account, membership and assignment
      // updates. Ignore updatedAt: booking is not a profile edit.
      const result = await User.updateOne({
        _id: account.id, accountStatus: "active", role: account.role,
        ...(account.role === "advisor"
          ? { inAdvisingSystem: true }
          : { assignedAdvisorId: account.assignedAdvisorId }),
      }, { $inc: { __v: 1 } }, { session, timestamps: false }).exec();
      return result.modifiedCount === 1;
    },
    async slot(id) {
      const row = await AdvisorAvailability.findById(id).session(session).lean().exec();
      return row ? slotDto(row) : null;
    },
    async appointment(id, studentId) {
      const row = await AdvisingAppointment.findOne({ _id: id, studentId }).session(session).lean().exec();
      return row ? appointmentDto(row) : null;
    },
    async publishSlots(slots) {
      await AdvisorAvailability.bulkWrite(slots.map((slot) => ({
        updateOne: {
          // A withdrawn occurrence can be republished for its original term
          // without orphaning cancelled historical appointments.
          filter: { advisorId: oid(slot.advisorId), termId: oid(slot.termId), startAt: slot.startAt, status: "withdrawn" },
          update: { $set: { status: "open", appointmentId: null }, $setOnInsert: { endAt: slot.endAt } },
          upsert: true,
        },
      })), { session });
    },
    async changeSlot(slot, now, transition) {
      const expectedAppointment = transition.from === "booked" ? transition.appointmentId : null;
      const appointmentId = transition.to === "booked" ? transition.appointmentId : null;
      const result = await AdvisorAvailability.updateOne({
        _id: slot.id, advisorId: slot.advisorId, termId: slot.termId, startAt: { $gt: now },
        status: transition.from, appointmentId: expectedAppointment,
      }, { $set: { status: transition.to, appointmentId } }, { session, runValidators: true }).exec();
      return result.modifiedCount === 1;
    },
    newId: () => String(new Types.ObjectId()),
    async insertAppointment({ id, ...appointment }) {
      await AdvisingAppointment.create([{ _id: oid(id), ...appointment }], { session });
    },
    async changeAppointment(appointment, now, replacement) {
      const result = await AdvisingAppointment.updateOne({
        _id: appointment.id, studentId: appointment.studentId, slotId: appointment.slotId,
        status: "booked", version: appointment.version, startAt: { $gt: now },
      }, {
        $set: replacement ?? { status: "cancelled" },
        $inc: { version: 1 },
      }, { session, runValidators: true }).exec();
      return result.modifiedCount === 1;
    },
    async notify(input, recipient) {
      await notifications.publishOnce(input, recipient, session);
    },
  };
}

export class OfficeHoursRepository implements OfficeHoursRepositoryPort {
  constructor(private readonly notifications: NotificationWriter = notificationRepository) {}

  async read<T>(run: (store: OfficeHoursReader) => Promise<T>): Promise<T> {
    await connectToDatabase();
    return run(reader(null));
  }

  async transact<T>(run: (store: OfficeHoursWriter) => Promise<T>): Promise<T> {
    const connection = await connectToDatabase();
    // Both unique indexes must exist before any booking mutation can run.
    await Promise.all([AdvisorAvailability.init(), AdvisingAppointment.init(), this.notifications.preparePublication()]);
    const session = await connection.startSession();
    try {
      return await session.withTransaction(() => run(writer(session, this.notifications)), {
        readConcern: { level: "snapshot" }, writeConcern: { w: "majority" },
      });
    } catch (error) {
      if (hasDuplicateIndex(error, "office_hours_advisor_start")) {
        throw new OfficeHoursConflict("One or more time slots are already published. No slots were changed.");
      }
      if (hasDuplicateIndex(error, "office_hours_student_booked_start")) {
        throw new OfficeHoursConflict("You already have an appointment at that time.");
      }
      throw error;
    } finally {
      await session.endSession();
    }
  }
}
