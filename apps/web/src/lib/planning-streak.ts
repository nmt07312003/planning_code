import { addDays, format, parseISO } from "date-fns";
import type { Task, TaskFilterInput } from "@open-sunsama/types";
import type { TasksApi } from "@open-sunsama/api-client";

export function calendarDay(date: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const part = (name: string) => parts.find((p) => p.type === name)!.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}

export function shiftDay(day: string, amount: number): string {
  return format(addDays(parseISO(day), amount), "yyyy-MM-dd");
}

export function planningHistoryFilters(today: string): TaskFilterInput {
  return {
    scheduledDateFrom: "0001-01-01",
    scheduledDateTo: today,
    sortBy: "createdAt",
    limit: 1000,
  };
}

/** Fetch every page: a year-long streak must not stop at a page or 14-day chart. */
export async function fetchPlanningHistory(
  list: TasksApi["list"],
  today: string,
  signal?: AbortSignal
) {
  const tasks = new Map<string, Task>();
  let totalPages = 1;
  for (let page = 1; page <= totalPages; page++) {
    const response = await list(
      { ...planningHistoryFilters(today), page },
      { signal }
    );
    if (page === 1) totalPages = Math.max(1, response.meta.totalPages);
    for (const task of response.data) tasks.set(task.id, task);
  }
  return [...tasks.values()];
}
