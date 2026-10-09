import { NextResponse } from "next/server";
import type { ScheduleService } from "@/services/schedule.service";
import {
  ScheduleAccessError,
  ScheduleDataError,
  ScheduleTermError,
  ScheduleUnavailableError,
} from "@/services/schedule.service";
import type { ScheduleViewer } from "@/types/schedule.types";
import { createSchedulePdf } from "@/utils/schedulePdf";
import { scheduleQuerySchema } from "@/validators/schedule.validator";

const privateHeaders = { "Cache-Control": "private, no-store", Vary: "Cookie" };

export function createSchedulePdfHandler(
  getViewer: (request: Request) => Promise<ScheduleViewer | null>,
  service: ScheduleService,
) {
  return async function GET(request: Request) {
    try {
      const viewer = await getViewer(request);
      if (!viewer) {
        return NextResponse.json(
          { error: "Sign in to download your schedule." },
          { status: 401, headers: privateHeaders },
        );
      }

      const params = new URL(request.url).searchParams;
      const query = scheduleQuerySchema.safeParse(Object.fromEntries(params));
      if (!query.success || [...params.keys()].some((key) => params.getAll(key).length > 1)) {
        return NextResponse.json(
          { error: "Invalid schedule query." },
          { status: 400, headers: privateHeaders },
        );
      }

      const schedule = await service.getProcessedScheduleForDownload(viewer, query.data);
      const pdf = await createSchedulePdf(schedule);
      const safeYear = schedule.term.academicYear.replace("/", "-");
      const filename = `schedule-${schedule.student.studentId}-${safeYear}-${schedule.term.season.toLowerCase()}.pdf`;
      return new Response(Buffer.from(pdf), {
        status: 200,
        headers: {
          ...privateHeaders,
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="${filename}"`,
        },
      });
    } catch (error) {
      if (error instanceof ScheduleAccessError) {
        return NextResponse.json({ error: error.message }, { status: 403, headers: privateHeaders });
      }
      if (error instanceof ScheduleUnavailableError) {
        return NextResponse.json({ error: error.message }, { status: 404, headers: privateHeaders });
      }
      if (error instanceof ScheduleTermError) {
        return NextResponse.json(
          { error: error.message, details: { terms: error.terms } },
          { status: 409, headers: privateHeaders },
        );
      }
      if (error instanceof ScheduleDataError) {
        return NextResponse.json({ error: error.message }, { status: 409, headers: privateHeaders });
      }
      console.error("Unable to download processed schedule:", error);
      return NextResponse.json({ error: "Internal server error" }, { status: 500, headers: privateHeaders });
    }
  };
}
