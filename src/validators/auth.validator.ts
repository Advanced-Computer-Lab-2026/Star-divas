import { z } from "zod";
import {
  FORMAT_PATTERNS,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  RESET_OTP_LENGTH,
} from "@/constants";

const gucEmail = z
  .string({ error: "Enter your GUC email address" })
  .trim()
  .toLowerCase()
  .refine(
    (value) =>
      FORMAT_PATTERNS.STUDENT_EMAIL.test(value) ||
      FORMAT_PATTERNS.STAFF_EMAIL.test(value),
    "Use your GUC email address (@student.guc.edu.eg or @guc.edu.eg)"
  );

export const newPasswordSchema = z
  .string({ error: "Enter a new password" })
  .min(PASSWORD_MIN_LENGTH, `Password must be at least ${PASSWORD_MIN_LENGTH} characters`)
  .max(PASSWORD_MAX_LENGTH, `Password must be at most ${PASSWORD_MAX_LENGTH} characters`)
  .regex(/[A-Za-z]/, "Password must include a letter")
  .regex(/\d/, "Password must include a number");

export const loginSchema = z.object({
  email: gucEmail,
  password: z
    .string({ error: "Enter your password" })
    .min(1, "Enter your password")
    .max(PASSWORD_MAX_LENGTH, "That email and password don't match. Check them and try again."),
});

export const passwordResetRequestSchema = z.object({ email: gucEmail });

export const passwordResetConfirmSchema = z.object({
  email: gucEmail,
  otp: z
    .string({ error: "Enter the code from your email" })
    .trim()
    .regex(
      new RegExp(`^\\d{${RESET_OTP_LENGTH}}$`),
      `Enter the ${RESET_OTP_LENGTH}-digit code from your email`
    ),
  newPassword: newPasswordSchema,
});

export type LoginInput = z.infer<typeof loginSchema>;
export type PasswordResetRequestInput = z.infer<typeof passwordResetRequestSchema>;
export type PasswordResetConfirmInput = z.infer<typeof passwordResetConfirmSchema>;
