import type { AccountStatus, UserRole } from "@/constants";
import type { ADVISING_APPOINTMENT_STATUSES, OFFICE_HOURS_SLOT_STATUSES } from "@/constants/officeHours";
import type { NotificationPublishInput, NotificationRecipient } from "@/types/notification.types";

export type SlotStatus = (typeof OFFICE_HOURS_SLOT_STATUSES)[number];
export type AppointmentStatus = (typeof ADVISING_APPOINTMENT_STATUSES)[number];

export interface OfficeHoursActor {
  id: string;
  role: UserRole;
}

export interface BookingAccount extends OfficeHoursActor {
  name: string;
  email: string;
  accountStatus: AccountStatus;
  inAdvisingSystem: boolean;
  assignedAdvisorId: string | null;
}

export interface BookingTerm {
  id: string;
  label: string;
  start: string;
  end: string;
}

export interface BookingSlot {
  id: string;
  advisorId: string;
  termId: string;
  startAt: Date;
  endAt: Date;
  status: SlotStatus;
}

export interface BookingAppointment {
  id: string;
  termId: string;
  slotId: string;
  studentId: string;
  advisorId: string;
  startAt: Date;
  endAt: Date;
  status: AppointmentStatus;
  version: number;
  studentName: string;
  advisorName: string;
}

export interface AvailabilityResponse {
  slots: { id: string; termId: string; startAt: string; endAt: string; status: "open" | "booked" }[];
  terms: BookingTerm[];
  advisor: { name: string; room: string | null } | null;
}

export interface AppointmentItem {
  id: string;
  termId: string;
  slotId: string;
  startAt: string;
  endAt: string;
  status: AppointmentStatus;
  version: number;
  studentName: string;
  advisorName: string;
  canCancel: boolean;
  canReschedule: boolean;
}

type NewSlot = Omit<BookingSlot, "id" | "status">;
type SlotTransition =
  | { from: "open"; to: "withdrawn" }
  | { from: "open"; to: "booked"; appointmentId: string }
  | { from: "booked"; to: "open"; appointmentId: string };
type NewAppointment = Omit<BookingAppointment, "version" | "status">;
type Replacement = Pick<BookingAppointment, "slotId" | "advisorId" | "advisorName" | "startAt" | "endAt">;

export interface OfficeHoursReader {
  account(id: string): Promise<BookingAccount | null>;
  room(advisorId: string): Promise<string | null>;
  terms(from: string): Promise<BookingTerm[]>;
  term(id: string): Promise<BookingTerm | null>;
  slots(advisorId: string, now: Date, onlyOpen: boolean, termId?: string): Promise<BookingSlot[]>;
  appointments(actor: OfficeHoursActor, termId?: string): Promise<BookingAppointment[]>;
}

export interface OfficeHoursWriter extends OfficeHoursReader {
  // A conditional write fences the live account against concurrent reassignment,
  // removal, or deactivation. There is no separate lock document.
  lockAccount(account: BookingAccount): Promise<boolean>;
  slot(id: string): Promise<BookingSlot | null>;
  appointment(id: string, studentId: string): Promise<BookingAppointment | null>;
  publishSlots(slots: NewSlot[]): Promise<void>;
  changeSlot(slot: BookingSlot, now: Date, transition: SlotTransition): Promise<boolean>;
  newId(): string;
  insertAppointment(appointment: NewAppointment): Promise<void>;
  changeAppointment(appointment: BookingAppointment, now: Date, replacement?: Replacement): Promise<boolean>;
  notify(input: NotificationPublishInput, recipient: NotificationRecipient): Promise<void>;
}

export interface OfficeHoursRepositoryPort {
  read<T>(run: (reader: OfficeHoursReader) => Promise<T>): Promise<T>;
  transact<T>(run: (writer: OfficeHoursWriter) => Promise<T>): Promise<T>;
}
