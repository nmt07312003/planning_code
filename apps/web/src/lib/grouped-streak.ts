import { isValid, parseISO } from "date-fns";
import type { StreakGroup, Task } from "@open-sunsama/types";
import { calendarDay, shiftDay } from "./planning-streak";

export type ActivityDayStatus =
  | "done"
  | "partial"
  | "pending"
  | "missed"
  | "other-day"
  | "empty"
  | "future"
  | "restored"
  | "rest";
export type StreakTask = Pick<
  Task,
  "activityId" | "scheduledDate" | "completedAt"
> &
  Partial<Pick<Task, "id">>;
export const ALL_STREAK_DAYS = [0, 1, 2, 3, 4, 5, 6];

/** Count planned, same-day completions by stable activity and task ids. */
export function groupedStreak(
  group: Pick<StreakGroup, "activityIds" | "dailyTarget" | "weekdays">,
  tasks: StreakTask[],
  today: string,
  timeZone: string,
  restoredDates: string[] = []
) {
  const activityIds = new Set(group.activityIds);
  const weekdays = new Set(
    group.weekdays.filter(
      (day) => Number.isInteger(day) && day >= 0 && day <= 6
    )
  );
  if (!weekdays.size) ALL_STREAK_DAYS.forEach((day) => weekdays.add(day));
  const target = Math.max(1, Math.min(20, Math.trunc(group.dailyTarget) || 1));
  const isRequiredDay = (date: string) =>
    weekdays.has(new Date(`${date}T12:00:00Z`).getUTCDay());
  const nextRequiredDay = (date: string, direction: 1 | -1) => {
    let cursor = shiftDay(date, direction);
    while (!isRequiredDay(cursor)) cursor = shiftDay(cursor, direction);
    return cursor;
  };
  const planned = new Map<string, StreakTask[]>();
  const completedCounts = new Map<string, number>();
  const seen = new Set<string>();
  for (const task of tasks) {
    const day = task.scheduledDate;
    if (
      !task.activityId ||
      !activityIds.has(task.activityId) ||
      !day ||
      !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
      !isValid(parseISO(day))
    )
      continue;
    if (task.id && seen.has(task.id)) continue;
    if (task.id) seen.add(task.id);
    planned.set(day, [...(planned.get(day) ?? []), task]);
    if (day > today || !task.completedAt) continue;
    const completedAt = new Date(task.completedAt);
    if (isValid(completedAt) && calendarDay(completedAt, timeZone) === day)
      completedCounts.set(day, (completedCounts.get(day) ?? 0) + 1);
  }
  const done = new Set(
    [...completedCounts]
      .filter(([day, count]) => count >= target && isRequiredDay(day))
      .map(([day]) => day)
  );
  const restored = new Set(
    restoredDates.filter(
      (date) =>
        /^\d{4}-\d{2}-\d{2}$/.test(date) &&
        isValid(parseISO(date)) &&
        date < today &&
        isRequiredDay(date)
    )
  );
  for (const date of restored) done.add(date);
  const dates = [...done].sort();
  let current = 0;
  let cursor = done.has(today) ? today : nextRequiredDay(today, -1);
  while (done.has(cursor)) {
    current++;
    cursor = nextRequiredDay(cursor, -1);
  }
  let longest = 0;
  let run = 0;
  let previous: string | undefined;
  for (const date of dates) {
    run = previous && nextRequiredDay(previous, 1) === date ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = date;
  }
  const statusForDay = (date: string): ActivityDayStatus => {
    if (!isRequiredDay(date)) return "rest";
    if (restored.has(date)) return "restored";
    const list = planned.get(date) ?? [];
    if (!list.length) return "empty";
    if (date > today) return "future";
    if (done.has(date)) return "done";
    if ((completedCounts.get(date) ?? 0) > 0)
      return date === today ? "partial" : "missed";
    if (list.every((task) => !!task.completedAt)) return "other-day";
    return date === today ? "pending" : "missed";
  };
  const progressForDay = (date: string) => ({
    completed: completedCounts.get(date) ?? 0,
    planned: planned.get(date)?.length ?? 0,
    target,
    required: isRequiredDay(date),
    restored: restored.has(date),
  });
  return {
    current,
    longest,
    dates,
    statusForDay,
    progressForDay,
    todayDone: done.has(today),
    todayStatus: statusForDay(today),
    plannedDays: [...planned.keys()],
  };
}
