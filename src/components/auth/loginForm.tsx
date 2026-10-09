"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Alert from "@/components/ui/alert";
import CreateSomethingButton from "@/components/ui/createSomethingButton";
import PasswordToggle from "@/components/ui/passwordToggle";
import TextField from "@/components/ui/textField";
import { FORGOT_PASSWORD_PATH } from "@/constants/auth";
import AuthCard from "./authCard";

export default function LoginForm({ passwordWasReset = false }: { passwordWasReset?: boolean }) {
    const router = useRouter();
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [error, setError] = useState<string | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [showPassword, setShowPassword] = useState(false);

    const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setError(null);
        setIsSubmitting(true);
        try {
            const response = await fetch("/api/auth/login", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email, password }),
            });
            const result = await response.json().catch(() => null);
            if (!response.ok) {
                setError(result?.error ?? "Unable to log in. Try again.");
                setIsSubmitting(false);
                return;
            }
            router.replace(result.user.homePath);
            router.refresh();
        } catch {
            setError("Unable to reach the server. Check your connection and try again.");
            setIsSubmitting(false);
        }
    };

    return (
        <AuthCard
            title="Welcome back"
            description="Log in with your GUC email to see your schedule, courses and requests."
            footer="There is no sign-up. Accounts are created by the university."
        >
            <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
                {passwordWasReset && !error ? (
                    <Alert tone="success">Password updated. Log in with your new password.</Alert>
                ) : null}
                {error ? <Alert tone="error">{error}</Alert> : null}
                <TextField
                    id="login-email"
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
                <TextField
                    id="login-password"
                    label="Password"
                    type={showPassword ? "text" : "password"}
                    name="password"
                    autoComplete="current-password"
                    trailing={
                        <PasswordToggle shown={showPassword} onToggle={() => setShowPassword((shown) => !shown)} />
                    }
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    disabled={isSubmitting}
                    required
                />
                <CreateSomethingButton
                    type="submit"
                    showIcon={false}
                    isLoading={isSubmitting}
                    disabled={!email || !password}
                    className="mt-2 w-full"
                >
                    Log in
                </CreateSomethingButton>
                <Link
                    href={FORGOT_PASSWORD_PATH}
                    className="flex min-h-11 items-center justify-center rounded-sm text-sm font-medium text-link active:text-link-active focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info-border"
                >
                    Forgot your password?
                </Link>
            </form>
        </AuthCard>
    );
}

export { LoginForm };
