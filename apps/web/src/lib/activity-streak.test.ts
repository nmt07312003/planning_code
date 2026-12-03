import { describe, expect, it } from "vitest";
import { activityStreak, type StreakTask } from "./activity-streak";
import { calendarDay, shiftDay } from "./planning-streak";
const zone = "Asia/Saigon";
const task = (
  day: string | null,
  activityId: string | null = "study",
  completed = true
): StreakTask => ({
  activityId,
  scheduledDate: day,
  completedAt: completed && day ? new Date(`${day}T12:00:00+07:00`) : null,
});
const streak = (tasks: StreakTask[], today = "2026-12-02", id = "study") =>
  activityStreak(id, tasks, today, zone);

describe("opt-in activity streaks", () => {
  it("separates activities by stable ID; unlinked and routine tasks cannot contribute", () => {
    const tasks = [
      task("2026-12-01"),
      task("2026-12-02"),
      task("2026-12-02", "bath"),
      task("2026-11-30", null),
    ];
    expect(streak(tasks)).toMatchObject({ current: 2, longest: 2 });
    expect(streak(tasks, "2026-12-02", "bath").current).toBe(1);
    expect(streak(tasks, "2026-12-02", "exercise").current).toBe(0);
    // Renaming the task or library title does not change its association.
    expect(
      streak([{ ...task("2026-12-02"), title: "New title" } as StreakTask])
        .current
    ).toBe(1);
  });
  it("requires both a scheduled day and same-day completion", () => {
    const result = streak([
      task(null),
      task("2026-12-01", "study", false),
      task("2026-12-02", "study", false),
    ]);
    expect(result).toMatchObject({
      current: 0,
      longest: 0,
      todayDone: false,
      todayStatus: "pending",
    });
    expect(result.statusForDay("2026-12-01")).toBe("missed");
    expect(result.statusForDay("2026-11-30")).toBe("empty");
  });
  it("does not award late or early completion to the planned day", () => {
    const result = streak([
      {
        ...task("2026-12-01"),
        completedAt: new Date("2026-12-02T00:00:00+07:00"),
      },
      {
        ...task("2026-12-02"),
        completedAt: new Date("2026-12-01T23:59:59+07:00"),
      },
    ]);
    expect(result.current).toBe(0);
    expect(result.todayStatus).toBe("other-day");
  });
  it("uses the user's local midnight, independent of the host timezone", () => {
    expect(calendarDay(new Date("2026-12-01T16:59:59Z"), zone)).toBe(
      "2026-12-01"
    );
    expect(calendarDay(new Date("2026-12-01T17:00:00Z"), zone)).toBe(
      "2026-12-02"
    );
    const tasks = [
      { ...task("2026-12-02"), completedAt: new Date("2026-12-01T17:00:00Z") },
    ];
    expect(streak(tasks).current).toBe(1);
    expect(
      activityStreak("study", tasks, "2026-12-02", "America/Los_Angeles")
        .current
    ).toBe(0);
  });
  it("counts a day once when at least one of several linked copies is done", () => {
    expect(
      streak([
        task("2026-12-02"),
        task("2026-12-02"),
        task("2026-12-02", "study", false),
      ])
    ).toMatchObject({ current: 1, dates: ["2026-12-02"], todayStatus: "done" });
  });
  it("never awards future recurring plans in advance", () => {
    const result = streak([
      task("2026-12-03"),
      task("2026-12-04", "study", false),
    ]);
    expect(result).toMatchObject({ current: 0, longest: 0, dates: [] });
    expect(result.statusForDay("2026-12-03")).toBe("future");
  });
  it("keeps yesterday's streak open until today ends, then breaks on a missed day", () => {
    const tasks = [task("2026-11-30"), task("2026-12-01")];
    expect(streak(tasks).current).toBe(2);
    expect(streak(tasks, "2026-12-03")).toMatchObject({
      current: 0,
      longest: 2,
    });
  });
  it("preserves the longest run across gaps, and recalculates after undo or rescheduling", () => {
    const tasks = [
      task("2026-11-27"),
      task("2026-11-28"),
      task("2026-11-29"),
      task("2026-12-01"),
      task("2026-12-02"),
    ];
    expect(streak(tasks)).toMatchObject({ current: 2, longest: 3 });
    expect(
      streak(
        tasks.map((t) =>
          t.scheduledDate === "2026-12-02" ? { ...t, completedAt: null } : t
        )
      ).current
    ).toBe(1);
    expect(
      streak([{ ...task("2026-12-02"), scheduledDate: "2026-12-01" }]).current
    ).toBe(0);
  });
  it("supports long history, leap days, and year boundaries; ignores invalid dates", () => {
    expect(
      streak(
        Array.from({ length: 45 }, (_, i) => task(shiftDay("2026-12-02", -i)))
      )
    ).toMatchObject({ current: 45, longest: 45 });
    expect(
      streak(
        [
          task("2024-02-28"),
          task("2024-02-29"),
          task("2024-03-01"),
          {
            activityId: "study",
            scheduledDate: "2024-02-30",
            completedAt: null,
          },
        ],
        "2024-03-01"
      ).current
    ).toBe(3);
    expect(
      streak([task("2026-12-31"), task("2027-01-01")], "2027-01-01").current
    ).toBe(2);
  });
});
