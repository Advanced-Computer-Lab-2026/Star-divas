import { z } from "zod";
import {
  PROFILE_BIO_MAX, PROFILE_FREE_HOURS_MAX, PROFILE_PHOTO_MAX_CHARS, PROFILE_PHOTO_PATTERN, PROFILE_ROOM_MAX, TIMETABLE_DAYS,
} from "@/constants";

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use a time like 09:30");

export const freeHourSlotSchema = z.object({
  day: z.enum(TIMETABLE_DAYS),
  start: time,
  end: time,
}).strict().refine((slot) => slot.start < slot.end, { message: "End time must be after start time", path: ["end"] });

export const updateProfileCardSchema = z.object({
  bio: z.string().trim().max(PROFILE_BIO_MAX, `Keep your bio under ${PROFILE_BIO_MAX} characters`).optional(),
  photo: z.string().max(PROFILE_PHOTO_MAX_CHARS, "That photo is too large").regex(PROFILE_PHOTO_PATTERN, "Use a JPEG, PNG or WebP photo").nullable().optional(),
  roomNumber: z.string().trim().max(PROFILE_ROOM_MAX, `Keep the room under ${PROFILE_ROOM_MAX} characters`).nullable().optional(),
  freeHours: z.array(freeHourSlotSchema).max(PROFILE_FREE_HOURS_MAX, `Add at most ${PROFILE_FREE_HOURS_MAX} free-hour slots`).optional(),
}).strict().refine((value) => Object.keys(value).length > 0, { message: "Nothing to update" })
  .superRefine((value, context) => {
    const slots = value.freeHours ?? [];
    for (let i = 0; i < slots.length; i += 1) {
      for (let j = i + 1; j < slots.length; j += 1) {
        const a = slots[i]; const b = slots[j];
        if (a.day === b.day && a.start < b.end && b.start < a.end) {
          context.addIssue({ code: "custom", message: `Free hours overlap on ${a.day}`, path: ["freeHours", j] });
        }
      }
    }
  });
