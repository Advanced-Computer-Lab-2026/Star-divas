import { z } from "zod";

const objectId = z.string().regex(/^[a-f\d]{24}$/i, "Enter a valid ID.").transform((id) => id.toLowerCase());
const version = z.int().positive();

export const officeHoursQuerySchema = z.strictObject({ termId: objectId.optional() });
export const publishOfficeHoursSchema = z.strictObject({
  termId: objectId,
  date: z.iso.date(),
  time: z.string().regex(/^(?:[01]\d|2[0-3]):(?:00|30)$/, "Choose a half-hour time."),
  repeatUntil: z.iso.date().optional(),
});
export const officeHoursSlotSchema = z.strictObject({ slotId: objectId });
export const updateAppointmentSchema = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("cancel"), appointmentId: objectId, version }),
  z.strictObject({ action: z.literal("reschedule"), appointmentId: objectId, version, slotId: objectId }),
]);

export type PublishOfficeHoursInput = z.infer<typeof publishOfficeHoursSchema>;
export type UpdateAppointmentInput = z.infer<typeof updateAppointmentSchema>;
