import type { WeeklySchedule as WeeklyScheduleData } from "@/types/schedule.types";
import { SLOT_TYPES } from "@/constants";
import ScheduleHeader from "./scheduleHeader";
import WeeklySchedule from "./weeklySchedule";

const legendStyles = { lecture: "bg-signature-peach", tutorial: "bg-signature-yellow", lab: "bg-signature-mint" };

export default function StudentScheduleView({ schedule }: { schedule: WeeklyScheduleData }) {
  return (
    <div className="space-y-lg">
      <ScheduleHeader schedule={schedule} />
      <ul aria-label="Meeting types" className="flex flex-wrap gap-md">
        {SLOT_TYPES.map((type) => (
          <li key={type} className="flex items-center gap-xs text-sm capitalize text-body">
            <span aria-hidden="true" className={`h-3 w-3 rounded-xs ${legendStyles[type]}`} />{type}
          </li>
        ))}
      </ul>
      <WeeklySchedule slots={schedule.slots} />
    </div>
  );
}
