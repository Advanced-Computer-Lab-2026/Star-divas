import type { Metadata } from "next";
import LoginForm from "@/components/auth/loginForm";

export const metadata: Metadata = {
  title: "Log in",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ reset?: string }>;
}) {
  const { reset } = await searchParams;
  return <LoginForm passwordWasReset={reset === "1"} />;
}
