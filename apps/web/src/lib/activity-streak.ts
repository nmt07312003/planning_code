import {
  groupedStreak,
  ALL_STREAK_DAYS,
  type StreakTask,
} from "./grouped-streak";
export type { ActivityDayStatus, StreakTask } from "./grouped-streak";

/** Individual activity streaks keep their existing daily rules. */
export function activityStreak(
  activityId: string,
  tasks: StreakTask[],
  today: string,
  timeZone: string,
  restoredDates: string[] = []
) {
  return groupedStreak(
    { activityIds: [activityId], dailyTarget: 1, weekdays: ALL_STREAK_DAYS },
    tasks,
    today,
    timeZone,
    restoredDates
  );
}
