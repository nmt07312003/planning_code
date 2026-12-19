import type { WorkSession } from "@open-sunsama/types";
import { shiftDay } from "./planning-streak";

/** Local calendar days may be 23 or 25 hours; never add a fixed 24h. */
export function focusDayWindow(date: string, zone: string) {
  const midnight = (day: string) => {
    const [y, m, d] = day.split("-").map(Number);
    const target = Date.UTC(y!, m! - 1, d!);
    const formatter = new Intl.DateTimeFormat("en", {
      timeZone: zone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    });
    let instant = target;
    for (let i = 0; i < 4; i++) {
      const parts = formatter.formatToParts(new Date(instant));
      const n = (key: string) =>
        Number(parts.find((p) => p.type === key)!.value);
      const local = Date.UTC(
        n("year"),
        n("month") - 1,
        n("day"),
        n("hour"),
        n("minute"),
        n("second")
      );
      const delta = target - local;
      instant += delta;
      if (!delta) break;
    }
    return new Date(instant);
  };
  return { start: midnight(date), end: midnight(shiftDay(date, 1)) };
}

export function sessionSeconds(
  session: WorkSession,
  start: Date,
  end: Date,
  now = new Date()
) {
  const from = Math.max(new Date(session.startedAt).getTime(), start.getTime());
  const to = Math.min(
    session.isRunning ? now.getTime() : new Date(session.endedAt).getTime(),
    end.getTime(),
    now.getTime()
  );
  return Math.max(0, Math.floor((to - from) / 1000));
}

export function focusDuration(seconds: number) {
  if (seconds < 60) return `${Math.max(0, seconds)} seconds`;
  const mins = Math.floor(seconds / 60);
  return mins < 60
    ? `${mins} min`
    : `${Math.floor(mins / 60)}h${mins % 60 ? ` ${mins % 60}m` : ""}`;
}
