import { OFFICE_HOURS_DURATION_MS } from "@/constants/officeHours";
import {
  OfficeHoursAccessError, OfficeHoursConflict, OfficeHoursInputError, OfficeHoursNotFound,
} from "@/services/officeHours.errors";
import type {
  AppointmentItem, AvailabilityResponse, BookingAccount, BookingAppointment, BookingSlot, BookingTerm,
  OfficeHoursActor, OfficeHoursReader, OfficeHoursRepositoryPort, OfficeHoursWriter,
} from "@/types/officeHours.types";
import { cairoOfficeHoursInstant, officeHoursWeeklyDates } from "@/utils/officeHoursDates.utils";
import { cairoDateString } from "@/utils/termDates";
import type { PublishOfficeHoursInput, UpdateAppointmentInput } from "@/validators/officeHours.validator";

type OfficeHoursRole = "advisor" | "advisingStudent";

function requireRole(actor: OfficeHoursActor, role?: OfficeHoursRole): void {
  if ((actor.role !== "advisor" && actor.role !== "advisingStudent") || (role && actor.role !== role)) {
    throw new OfficeHoursAccessError("You don't have access to this office-hours action.");
  }
}

function activeAdvisor(account: BookingAccount | null): account is BookingAccount {
  return account?.role === "advisor" && account.accountStatus === "active" && account.inAdvisingSystem;
}

function inTerm(date: string, term: BookingTerm): boolean {
  return term.start <= date && date <= term.end;
}

async function loadAccount(store: OfficeHoursReader, actor: OfficeHoursActor): Promise<BookingAccount> {
  const account = await store.account(actor.id);
  if (!account || account.accountStatus !== "active" || account.role !== actor.role ||
      (account.role === "advisor" && !activeAdvisor(account))) {
    throw new OfficeHoursAccessError("Only active advising students and advisors in the advising system can use office hours.");
  }
  return account;
}

async function currentAdvisor(store: OfficeHoursReader, student: BookingAccount): Promise<BookingAccount | null> {
  if (!student.assignedAdvisorId) return null;
  const advisor = await store.account(student.assignedAdvisorId);
  return activeAdvisor(advisor) ? advisor : null;
}

async function fence(store: OfficeHoursWriter, account: BookingAccount) {
  if (!await store.lockAccount(account)) {
    throw new OfficeHoursConflict("Advising access changed. Refresh and try again.");
  }
}

async function destination(store: OfficeHoursWriter, advisor: BookingAccount, slotId: string, now: Date, termId?: string) {
  const slot = await store.slot(slotId);
  if (!slot || slot.advisorId !== advisor.id) throw new OfficeHoursNotFound("Office-hours slot not found.");
  if (termId && slot.termId !== termId) {
    throw new OfficeHoursConflict("Choose another slot in the appointment's academic term.");
  }
  if (slot.status !== "open" || slot.startAt <= now) {
    throw new OfficeHoursConflict("This slot is no longer available.");
  }
  const term = await store.term(slot.termId);
  if (!term || !inTerm(cairoDateString(slot.startAt), term)) {
    throw new OfficeHoursConflict("This slot is no longer within its academic term.");
  }
  return slot;
}

function appointmentItem(appointment: BookingAppointment, isStudent: boolean, hasAdvisor: boolean, now: Date): AppointmentItem {
  const canCancel = isStudent && appointment.status === "booked" && appointment.startAt > now;
  return {
    id: appointment.id, termId: appointment.termId, slotId: appointment.slotId,
    startAt: appointment.startAt.toISOString(), endAt: appointment.endAt.toISOString(),
    status: appointment.status, version: appointment.version,
    studentName: appointment.studentName, advisorName: appointment.advisorName,
    canCancel, canReschedule: canCancel && hasAdvisor,
  };
}

const noticeTitles = {
  booked: "Office-hours appointment booked",
  cancelled: "Office-hours appointment cancelled",
  rescheduled: "Office-hours appointment rescheduled",
  moved: "Office-hours appointment moved to another advisor",
} as const;

const noticeTime = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Africa/Cairo", dateStyle: "medium", timeStyle: "short", hourCycle: "h23",
});

async function notify(
  store: OfficeHoursWriter,
  advisor: BookingAccount | null,
  student: BookingAccount,
  appointment: Pick<BookingAppointment, "id" | "startAt">,
  version: number,
  event: keyof typeof noticeTitles,
) {
  // An active former advisor remains a counterparty to a cancellation or move,
  // but a removed advisor may not follow a link into the advising workspace.
  if (!advisor || advisor.role !== "advisor" || advisor.accountStatus !== "active") return;
  const time = `${noticeTime.format(appointment.startAt)} (Cairo time)`;
  const messages = {
    booked: `${student.name} booked office hours for ${time}.`,
    cancelled: `${student.name} cancelled their office-hours appointment for ${time}.`,
    rescheduled: `${student.name} rescheduled their office-hours appointment to ${time}.`,
    moved: `${student.name} moved their office-hours appointment originally booked for ${time} to another advisor.`,
  };
  await store.notify({
    recipientId: advisor.id,
    eventKey: `office-hours:${appointment.id}:${event}:${version}`,
    category: "schedule", title: noticeTitles[event], message: messages[event],
    ...(advisor.inAdvisingSystem ? { actionUrl: "/advisor/office-hours" } : {}),
    relatedEntity: { entityType: "advising_appointment", entityId: appointment.id },
  }, { id: advisor.id, email: advisor.email, role: advisor.role });
}

export class OfficeHoursService {
  constructor(private readonly repository: OfficeHoursRepositoryPort, private readonly clock = () => new Date()) {}

  availability(actor: OfficeHoursActor, termId?: string): Promise<AvailabilityResponse> {
    requireRole(actor);
    return this.repository.read(async (store) => {
      const account = await loadAccount(store, actor);
      const now = this.clock();
      const terms = await store.terms(cairoDateString(now));
      const isStudent = actor.role === "advisingStudent";
      const advisor = isStudent ? await currentAdvisor(store, account) : account;
      if (!advisor) return { terms, advisor: null, slots: [] };
      const [rows, room] = await Promise.all([store.slots(advisor.id, now, isStudent, termId), store.room(advisor.id)]);
      const termsById = new Map(terms.map((term) => [term.id, term]));
      const slots = rows.flatMap((slot): AvailabilityResponse["slots"] => {
        if (slot.status === "withdrawn") return [];
        const term = termsById.get(slot.termId);
        if (isStudent && (!term || !inTerm(cairoDateString(slot.startAt), term))) return [];
        return [{ id: slot.id, termId: slot.termId, startAt: slot.startAt.toISOString(), endAt: slot.endAt.toISOString(), status: slot.status }];
      });
      return { slots, terms, advisor: { name: advisor.name, room } };
    });
  }

  appointments(actor: OfficeHoursActor, termId?: string): Promise<{ appointments: AppointmentItem[] }> {
    requireRole(actor);
    return this.repository.read(async (store) => {
      const account = await loadAccount(store, actor);
      const now = this.clock();
      const isStudent = actor.role === "advisingStudent";
      const advisor = isStudent ? await currentAdvisor(store, account) : null;
      const rows = await store.appointments(actor, termId);
      return { appointments: rows.map((row) => appointmentItem(row, isStudent, !!advisor, now)) };
    });
  }

  publish(actor: OfficeHoursActor, input: PublishOfficeHoursInput): Promise<{ count: number }> {
    requireRole(actor, "advisor");
    return this.repository.transact(async (store) => {
      const advisor = await loadAccount(store, actor);
      const term = await store.term(input.termId);
      if (!term) throw new OfficeHoursNotFound("Academic term not found.");
      const until = input.repeatUntil ?? input.date;
      if (until < input.date || !inTerm(input.date, term) || !inTerm(until, term)) {
        throw new OfficeHoursInputError("Choose dates within the academic term, with the repeat end on or after the first date.");
      }
      const dates = officeHoursWeeklyDates(input.date, until);
      if (!dates) throw new OfficeHoursInputError("Choose a shorter weekly repeat range.");
      const now = this.clock();
      const slots = dates.map((date) => {
        const startAt = cairoOfficeHoursInstant(date, input.time);
        if (!startAt) throw new OfficeHoursInputError(`The time on ${date} is skipped or occurs twice in Cairo. Choose another time.`);
        if (startAt <= now) throw new OfficeHoursInputError("All slots must start in the future.");
        return { termId: term.id, advisorId: advisor.id, startAt, endAt: new Date(startAt.getTime() + OFFICE_HOURS_DURATION_MS) };
      });
      await fence(store, advisor);
      await store.publishSlots(slots);
      return { count: slots.length };
    });
  }

  withdraw(actor: OfficeHoursActor, slotId: string): Promise<{ slotId: string }> {
    requireRole(actor, "advisor");
    return this.repository.transact(async (store) => {
      const advisor = await loadAccount(store, actor);
      const slot = await store.slot(slotId);
      if (!slot || slot.advisorId !== advisor.id) throw new OfficeHoursNotFound("Office-hours slot not found.");
      const now = this.clock();
      await fence(store, advisor);
      if (!await store.changeSlot(slot, now, { from: "open", to: "withdrawn" })) {
        throw new OfficeHoursConflict("Only future, unbooked slots can be withdrawn.");
      }
      return { slotId };
    });
  }

  book(actor: OfficeHoursActor, slotId: string): Promise<{ appointmentId: string }> {
    requireRole(actor, "advisingStudent");
    return this.repository.transact(async (store) => {
      const student = await loadAccount(store, actor);
      const advisor = await currentAdvisor(store, student);
      if (!advisor) throw new OfficeHoursAccessError("You need an active assigned advisor to book office hours.");
      const now = this.clock();
      const slot = await destination(store, advisor, slotId, now);
      const id = store.newId();
      await fence(store, advisor);
      await fence(store, student);
      if (!await store.changeSlot(slot, now, { from: "open", to: "booked", appointmentId: id })) {
        throw new OfficeHoursConflict("This slot is no longer available.");
      }
      await store.insertAppointment({
        id, slotId: slot.id, termId: slot.termId, startAt: slot.startAt, endAt: slot.endAt,
        studentId: student.id, studentName: student.name, advisorId: advisor.id, advisorName: advisor.name,
      });
      await notify(store, advisor, student, { id, startAt: slot.startAt }, 1, "booked");
      return { appointmentId: id };
    });
  }

  update(actor: OfficeHoursActor, input: UpdateAppointmentInput): Promise<{ appointmentId: string; version: number }> {
    requireRole(actor, "advisingStudent");
    return this.repository.transact(async (store) => {
      const student = await loadAccount(store, actor);
      const appointment = await store.appointment(input.appointmentId, student.id);
      if (!appointment) throw new OfficeHoursNotFound("Appointment not found.");
      const now = this.clock();
      if (appointment.status !== "booked" || appointment.startAt <= now || appointment.version !== input.version) {
        throw new OfficeHoursConflict("This appointment has changed or already started. Refresh and try again.");
      }
      const original = await store.slot(appointment.slotId);
      if (!original || original.advisorId !== appointment.advisorId || original.termId !== appointment.termId) {
        throw new OfficeHoursConflict("The original slot is no longer linked to this appointment.");
      }
      const version = appointment.version + 1;
      const oldAdvisor = await store.account(appointment.advisorId);
      let next: { slot: BookingSlot; advisor: BookingAccount } | undefined;
      if (input.action === "reschedule") {
        const advisor = await currentAdvisor(store, student);
        if (!advisor) throw new OfficeHoursAccessError("You need an active assigned advisor to reschedule office hours.");
        const slot = await destination(store, advisor, input.slotId, now, appointment.termId);
        await fence(store, advisor);
        next = { slot, advisor };
      }
      await fence(store, student);
      const reference = { appointmentId: appointment.id };
      if (next && !await store.changeSlot(next.slot, now, { from: "open", to: "booked", ...reference })) {
        throw new OfficeHoursConflict("This slot is no longer available.");
      }
      if (!await store.changeSlot(original, now, { from: "booked", to: "open", ...reference })) {
        throw new OfficeHoursConflict("The original slot is no longer linked to this appointment.");
      }
      const replacement = next && {
        slotId: next.slot.id, startAt: next.slot.startAt, endAt: next.slot.endAt,
        advisorId: next.advisor.id, advisorName: next.advisor.name,
      };
      if (!await store.changeAppointment(appointment, now, replacement)) {
        throw new OfficeHoursConflict("This appointment has changed. Refresh and try again.");
      }
      if (next) {
        if (appointment.advisorId !== next.advisor.id) {
          await notify(store, oldAdvisor, student, appointment, version, "moved");
        }
        await notify(store, next.advisor, student, { id: appointment.id, startAt: next.slot.startAt }, version, "rescheduled");
      } else {
        await notify(store, oldAdvisor, student, appointment, version, "cancelled");
      }
      return { ...reference, version };
    });
  }
}
