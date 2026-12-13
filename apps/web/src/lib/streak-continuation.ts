export interface StreakContinuation {
  today: string;
  plannedDays: string[];
  weekdays?: number[];
}

function validDay(day: string) {
  const date = new Date(`${day}T12:00:00Z`);
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(day) &&
    Number.isFinite(date.getTime()) &&
    date.toISOString().slice(0, 10) === day
  );
}
function nextDay(day: string) {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

/** Extend the same activity after its existing plans; never backfill missed days. */
export function continuationStart({ today, plannedDays }: StreakContinuation) {
  const latest = plannedDays.filter(validDay).sort().at(-1);
  return latest && latest >= today ? nextDay(latest) : today;
}

export function continuationDates(plan: StreakContinuation, count: number) {
  if (
    !validDay(plan.today) ||
    !Number.isInteger(count) ||
    count < 1 ||
    count > 90
  )
    return [];
  const weekdays = new Set(plan.weekdays ?? [0, 1, 2, 3, 4, 5, 6]);
  if (
    ![...weekdays].some((day) => Number.isInteger(day) && day >= 0 && day <= 6)
  )
    return [];
  const dates: string[] = [];
  let cursor = continuationStart(plan);
  for (let tries = 0; dates.length < count && tries < count * 7; tries++) {
    if (weekdays.has(new Date(`${cursor}T12:00:00Z`).getUTCDay()))
      dates.push(cursor);
    cursor = nextDay(cursor);
  }
  return dates;
}
