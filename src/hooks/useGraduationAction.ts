"use client";
import { useEffect, useState } from "react";
import { GRADUATION_ACTION_FEEDBACK_MS, GRADUATION_ACTION_LABELS } from "@/constants/graduation";

export type GraduationAction = keyof typeof GRADUATION_ACTION_LABELS;
type Feedback = { action: GraduationAction; phase: "pending" | "success" | "error" };

export function useGraduationAction() {
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  useEffect(() => {
    if (!feedback || feedback.phase === "pending") return;
    const timer = setTimeout(() => setFeedback(null), GRADUATION_ACTION_FEEDBACK_MS);
    return () => clearTimeout(timer);
  }, [feedback]);
  const label = (action: GraduationAction, fallback: string) => feedback?.action === action
    ? GRADUATION_ACTION_LABELS[action][feedback.phase] : fallback;
  return { feedback, setFeedback, label };
}
