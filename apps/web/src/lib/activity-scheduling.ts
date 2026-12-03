import { addMinutes, parse } from "date-fns";
import type { LibraryActivity } from "@open-sunsama/types";
import type { getApi } from "./api";

type Api = ReturnType<typeof getApi>;
export type ActivityScheduleApi = {
  tasks: Pick<Api["tasks"], "create">;
  timeBlocks: Pick<Api["timeBlocks"], "create">;
};

/** Track task creation separately so a failed time block never invites a duplicate task. */
export async function createActivityCopies(
  api: ActivityScheduleApi,
  activity: LibraryActivity,
  dates: string[],
  startTime?: string
) {
  const createdDates: string[] = [];
  const failedDates: string[] = [];
  const unscheduledDates: string[] = [];
  for (const date of [...new Set(dates)].sort()) {
    let task;
    try {
      task = await api.tasks.create({
        title: activity.title,
        activityId: activity.id,
        scheduledDate: date,
        ...(activity.estimatedMins
          ? { estimatedMins: activity.estimatedMins }
          : {}),
        ...(activity.priority ? { priority: activity.priority } : {}),
        ...(activity.notes ? { notes: activity.notes } : {}),
      });
      createdDates.push(date);
    } catch {
      failedDates.push(date);
      continue;
    }
    if (startTime && /^\d{2}:\d{2}$/.test(startTime)) {
      try {
        const start = parse(
          `${date} ${startTime}`,
          "yyyy-MM-dd HH:mm",
          new Date()
        );
        await api.timeBlocks.create({
          taskId: task.id,
          title: activity.title,
          startTime: start,
          endTime: addMinutes(start, activity.estimatedMins ?? 60),
          ...(activity.color ? { color: activity.color } : {}),
        });
      } catch {
        unscheduledDates.push(date);
      }
    }
  }
  return {
    created: createdDates.length,
    failed: failedDates.length,
    createdDates,
    failedDates,
    unscheduledDates,
  };
}
