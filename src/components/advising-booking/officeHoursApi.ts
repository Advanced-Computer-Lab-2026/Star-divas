import type { AppointmentItem, AvailabilityResponse, BookingTerm } from "@/types/officeHours.types";

export type Slot = AvailabilityResponse["slots"][number];
export type Appointment = AppointmentItem;
export type Term = Pick<BookingTerm, "id" | "label"> & Partial<Pick<BookingTerm, "start" | "end">>;
export type Availability = Omit<AvailabilityResponse, "terms"> & { terms: Term[] };
export type PublishSlot = { termId: string; date: string; time: string; repeatUntil?: string };

export type Change =
  | { kind: "publish"; input: PublishSlot }
  | { kind: "withdraw" | "book"; slot: Slot }
  | { kind: "cancel"; appointment: Appointment }
  | { kind: "reschedule"; appointment: Appointment; slot: Slot };

const availabilityUrl = "/api/advising/availability";
const appointmentsUrl = "/api/advising/appointments";

export class OfficeHoursError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

async function request(url: string, init?: RequestInit): Promise<unknown> {
  const response = await fetch(url, { credentials: "same-origin", cache: "no-store", ...init });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const message = [payload?.error, payload?.message].find(
      (value) => typeof value === "string" && value.trim(),
    );
    throw new OfficeHoursError(message ?? "The server could not complete this request.", response.status);
  }
  return payload?.data;
}

export async function readAvailability(signal: AbortSignal): Promise<Availability> {
  const payload = (await request(availabilityUrl, { signal })) as Availability | null;
  if (!Array.isArray(payload?.slots) || !Array.isArray(payload.terms) || payload.advisor === undefined) {
    throw new Error("The availability response could not be read.");
  }
  return payload;
}

export async function readAppointments(signal: AbortSignal): Promise<Appointment[]> {
  const payload = (await request(appointmentsUrl, { signal })) as { appointments?: Appointment[] } | null;
  if (!Array.isArray(payload?.appointments)) {
    throw new Error("The appointments response could not be read.");
  }
  return payload.appointments;
}

export async function saveChange(change: Change) {
  const send = (url: string, method: string, body: object) =>
    request(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

  switch (change.kind) {
    case "publish":
      return send(availabilityUrl, "POST", change.input);
    case "withdraw":
      return send(availabilityUrl, "DELETE", { slotId: change.slot.id });
    case "book":
      return send(appointmentsUrl, "POST", { slotId: change.slot.id });
    case "cancel":
    case "reschedule":
      return send(appointmentsUrl, "PATCH", {
        appointmentId: change.appointment.id,
        version: change.appointment.version,
        action: change.kind,
        ...(change.kind === "reschedule" ? { slotId: change.slot.id } : {}),
      });
  }
}
