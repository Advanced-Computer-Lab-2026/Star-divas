import { z } from "zod";
import { deriveStudentWorkflow } from "@/services/student-workflow";

const workflowEventSchema = z.object({
  status: z.string(),
  updatedAt: z.string().nullable().optional(),
  submittedAt: z.string().nullable().optional(),
  resolvedAt: z.string().nullable().optional(),
  completedAt: z.string().nullable().optional(),
  expiresAt: z.string().nullable().optional(),
});

const workflowTestSchema = z.object({
  studentType: z.enum(["normalStudent", "advisingStudent"]),
  schedule: z.object({
    status: z.string(),
    isValid: z.boolean().optional(),
    updatedAt: z.string().nullable().optional(),
  }).nullable().optional(),
  swapRequests: z.array(workflowEventSchema).optional(),
  slotChangeRequests: z.array(workflowEventSchema).optional(),
  approvalRequests: z.array(workflowEventSchema).optional(),
  extraHoursRequests: z.array(workflowEventSchema).optional(),
  now: z.coerce.date().optional(),
});

export async function POST(request: Request) {
  if (process.env.NODE_ENV === "production") {
    return Response.json({ error: "Not found" }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Request body must be valid JSON" }, { status: 400 });
  }

  const parsed = workflowTestSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Invalid workflow snapshot", issues: parsed.error.flatten() }, { status: 400 });
  }

  return Response.json({ workflow: deriveStudentWorkflow(parsed.data) });
}