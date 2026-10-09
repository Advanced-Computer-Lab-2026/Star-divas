"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Alert from "@/components/ui/alert";
import CreateSomethingButton from "@/components/ui/createSomethingButton";
import PasswordToggle from "@/components/ui/passwordToggle";
import SecondaryButton from "@/components/ui/secondaryButton";
import TextField from "@/components/ui/textField";
import {
    LOGIN_PATH,
    PASSWORD_MIN_LENGTH,
    RESET_OTP_LENGTH,
    RESET_OTP_RESEND_COOLDOWN_SECONDS,
    RESET_OTP_TTL_MINUTES,
} from "@/constants/auth";
import AuthCard from "./authCard";

const NETWORK_ERROR = "Unable to reach the server. Check your connection and try again.";

async function postJson(
    url: string,
    body: unknown
): Promise<{ ok: boolean; error?: string; devNote?: string }> {
    try {
        const response = await fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
        });
        const result = await response.json().catch(() => null);
        return response.ok
            ? { ok: true, devNote: result?.devNote }
            : { ok: false, error: result?.error ?? "Something went wrong. Try again." };
    } catch {
        return { ok: false, error: NETWORK_ERROR };
    }
}

const backToLogin = (
    <Link href={LOGIN_PATH} className="inline-flex min-h-11 items-center rounded-sm font-medium text-link active:text-link-active focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info-border">
        Back to log in
    </Link>
);

export default function ForgotPasswordForm() {
    const router = useRouter();
    const [step, setStep] = useState<"request" | "confirm">("request");
    const [email, setEmail] = useState("");
    const [otp, setOtp] = useState("");
    const [newPassword, setNewPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [error, setError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [showPasswords, setShowPasswords] = useState(false);

    const requestCode = async (isResend: boolean) => {
        setError(null);
        setNotice(null);
        setIsSubmitting(true);
        const result = await postJson("/api/auth/password-reset/request", { email });
        setIsSubmitting(false);
        if (!result.ok) {
            setError(result.error ?? null);
            return;
        }
        setStep("confirm");
        if (result.devNote) {
            setNotice(result.devNote);
        } else if (isResend) {
            setNotice(
                `If ${RESET_OTP_RESEND_COOLDOWN_SECONDS} seconds have passed since the last code, a new one was sent.`
            );
        }
    };

    const handleRequest = (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        void requestCode(false);
    };

    const passwordMismatch =
        confirmPassword.length > 0 && confirmPassword !== newPassword
            ? "Passwords do not match"
            : undefined;

    const handleConfirm = async (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (newPassword !== confirmPassword) return;
        setError(null);
        setNotice(null);
        setIsSubmitting(true);
        const result = await postJson("/api/auth/password-reset/confirm", {
            email,
            otp,
            newPassword,
        });
        if (!result.ok) {
            setError(result.error ?? null);
            setIsSubmitting(false);
            return;
        }
        router.replace(`${LOGIN_PATH}?reset=1`);
    };

    if (step === "request") {
        return (
            <AuthCard
                title="Reset your password"
                description="Enter your GUC email and we will send it a one-time password."
                footer={backToLogin}
            >
                <form onSubmit={handleRequest} noValidate className="flex flex-col gap-4">
                    {error ? <Alert tone="error">{error}</Alert> : null}
                    <TextField
                        id="reset-email"
                        label="GUC email"
                        type="email"
                        name="email"
                        autoComplete="username"
                        placeholder="name@student.guc.edu.eg"
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                        disabled={isSubmitting}
                        required
                    />
                    <CreateSomethingButton
                        type="submit"
                        showIcon={false}
                        isLoading={isSubmitting}
                        disabled={!email}
                        className="mt-2 w-full"
                    >
                        Send code
                    </CreateSomethingButton>
                </form>
            </AuthCard>
        );
    }

    return (
        <AuthCard
            title="Enter your code"
            description={
                <>
                    If an active account uses <span className="font-medium text-ink">{email}</span>, a{" "}
                    {RESET_OTP_LENGTH}-digit code was sent to it. The code expires in{" "}
                    {RESET_OTP_TTL_MINUTES} minutes.
                </>
            }
            footer={backToLogin}
        >
            <form onSubmit={handleConfirm} noValidate className="flex flex-col gap-4">
                {error ? <Alert tone="error">{error}</Alert> : null}
                {notice ? <Alert tone="info">{notice}</Alert> : null}
                <TextField
                    id="reset-otp"
                    label="One-time password"
                    name="otp"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={RESET_OTP_LENGTH}
                    value={otp}
                    onChange={(event) => setOtp(event.target.value.replace(/\D/g, ""))}
                    disabled={isSubmitting}
                    required
                />
                <TextField
                    id="reset-new-password"
                    label="New password"
                    type={showPasswords ? "text" : "password"}
                    trailing={
                        <PasswordToggle
                            shown={showPasswords}
                            onToggle={() => setShowPasswords((shown) => !shown)}
                            fieldLabel="new passwords"
                        />
                    }
                    name="newPassword"
                    autoComplete="new-password"
                    helperText={`At least ${PASSWORD_MIN_LENGTH} characters, with a letter and a number.`}
                    value={newPassword}
                    onChange={(event) => setNewPassword(event.target.value)}
                    disabled={isSubmitting}
                    required
                />
                <TextField
                    id="reset-confirm-password"
                    label="Confirm new password"
                    type={showPasswords ? "text" : "password"}
                    name="confirmPassword"
                    autoComplete="new-password"
                    error={passwordMismatch}
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    disabled={isSubmitting}
                    required
                />
                <CreateSomethingButton
                    type="submit"
                    showIcon={false}
                    isLoading={isSubmitting}
                    disabled={
                        otp.length !== RESET_OTP_LENGTH ||
                        !newPassword ||
                        newPassword !== confirmPassword
                    }
                    className="mt-2 w-full"
                >
                    Update password
                </CreateSomethingButton>
                <div className="flex flex-col gap-2 sm:flex-row">
                    <SecondaryButton
                        size="sm"
                        className="flex-1"
                        disabled={isSubmitting}
                        onClick={() => void requestCode(true)}
                    >
                        Resend code
                    </SecondaryButton>
                    <SecondaryButton
                        size="sm"
                        className="flex-1"
                        disabled={isSubmitting}
                        onClick={() => {
                            setStep("request");
                            setError(null);
                            setNotice(null);
                            setOtp("");
                        }}
                    >
                        Use a different email
                    </SecondaryButton>
                </div>
            </form>
        </AuthCard>
    );
}

export { ForgotPasswordForm };
