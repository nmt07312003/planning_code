import { describe, expect, it } from "vitest";
import { continuationDates, continuationStart } from "./streak-continuation";
import { activityStreak } from "./activity-streak";
import { groupedStreak, ALL_STREAK_DAYS } from "./grouped-streak";

describe("continuing the same habit", () => {
  it("adds the next 15 days without overlapping an existing 15-day plan", () => {
    const initial = continuationDates(
      { today: "2026-12-01", plannedDays: [] },
      15
    );
    const next = continuationDates(
      { today: "2026-12-10", plannedDays: initial },
      15
    );
    expect(initial).toHaveLength(15);
    expect(next[0]).toBe("2026-12-16");
    expect(next.at(-1)).toBe("2026-12-30");
    expect(new Set([...initial, ...next]).size).toBe(30);
    const tasks = [...initial, ...next].map((day, i) => ({
      id: String(i),
      activityId: "reading",
      scheduledDate: day,
      completedAt: new Date(`${day}T12:00:00+07:00`),
    }));
    expect(
      activityStreak("reading", tasks, "2026-12-30", "Asia/Ho_Chi_Minh").current
    ).toBe(30);
    expect(
      groupedStreak(
        {
          activityIds: ["reading", "listening"],
          dailyTarget: 1,
          weekdays: ALL_STREAK_DAYS,
        },
        tasks.map((t, i) => ({
          ...t,
          activityId: i % 2 ? "reading" : "listening",
        })),
        "2026-12-30",
        "Asia/Ho_Chi_Minh"
      ).current
    ).toBe(30);
  });
  it("keeps group rest days and carries dates across years", () => {
    const dates = continuationDates(
      {
        today: "2026-12-25",
        plannedDays: ["2026-12-25"],
        weekdays: [1, 2, 3, 4, 5],
      },
      7
    );
    expect(dates[0]).toBe("2026-12-28");
    expect(dates.at(-1)).toBe("2027-01-05");
    expect(dates).not.toContain("2027-01-02");
  });
  it("starts today after an expired plan without fabricating past completions", () => {
    expect(
      continuationStart({
        today: "2026-12-13",
        plannedDays: ["2026-12-01", "invalid"],
      })
    ).toBe("2026-12-13");
    expect(
      continuationDates({ today: "2026-12-13", plannedDays: [] }, 0)
    ).toEqual([]);
    expect(
      continuationDates(
        { today: "2026-12-13", plannedDays: [], weekdays: [] },
        15
      )
    ).toEqual([]);
  });
});
