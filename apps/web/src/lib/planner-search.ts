import { format, isValid, parseISO } from "date-fns";

export function plannerDate(value: unknown): string | undefined {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    return undefined;
  const date = parseISO(value);
  return isValid(date) && format(date, "yyyy-MM-dd") === value
    ? value
    : undefined;
}

export function plannerWeek(value: unknown): number | undefined {
  if (typeof value !== "number" && typeof value !== "string") return undefined;
  const week = Number(value);
  return Number.isInteger(week) && week >= -520 && week <= 520
    ? week
    : undefined;
}
