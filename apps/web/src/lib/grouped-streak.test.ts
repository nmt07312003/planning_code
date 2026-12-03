import { describe, expect, it } from "vitest";
import {
  groupedStreak,
  ALL_STREAK_DAYS,
  type StreakTask,
} from "./grouped-streak";
const group = {
  activityIds: ["reading", "listening"],
  dailyTarget: 1,
  weekdays: ALL_STREAK_DAYS,
};
const task = (id: string, activityId: string, day: string): StreakTask => ({
  id,
  activityId,
  scheduledDate: day,
  completedAt: new Date(`${day}T12:00:00+07:00`),
});
const run = (tasks: StreakTask[], today = "2026-12-03", rule = group) =>
  groupedStreak(rule, tasks, today, "Asia/Saigon");
describe("grouped habit streaks", () => {
  it("continues one streak across different member activities", () => {
    expect(
      run([
        task("1", "reading", "2026-12-01"),
        task("2", "listening", "2026-12-02"),
        task("3", "reading", "2026-12-03"),
      ])
    ).toMatchObject({ current: 3, longest: 3 });
  });
  it("counts each day once and ignores unrelated or unlinked tasks", () => {
    const result = run([
      task("1", "reading", "2026-12-03"),
      task("2", "listening", "2026-12-03"),
      task("3", "bath", "2026-12-02"),
      { ...task("4", "reading", "2026-12-02"), activityId: null },
    ]);
    expect(result).toMatchObject({ current: 1, dates: ["2026-12-03"] });
  });
  it("enforces a daily target without double counting repeated task ids", () => {
    const first = task("1", "reading", "2026-12-03");
    const rule = { ...group, dailyTarget: 2 };
    expect(run([first, first], undefined, rule)).toMatchObject({
      current: 0,
      todayStatus: "partial",
    });
    expect(
      run([first, task("2", "listening", "2026-12-03")], undefined, rule)
        .current
    ).toBe(1);
  });
  it("skips planned rest days but breaks on a missed required day", () => {
    const rule = { ...group, weekdays: [1, 2, 3, 4, 5] };
    const tasks = [
      task("1", "reading", "2026-12-04"),
      task("2", "listening", "2026-12-07"),
    ];
    const result = run(tasks, "2026-12-07", rule);
    expect(result).toMatchObject({ current: 2, longest: 2 });
    expect(result.statusForDay("2026-12-06")).toBe("rest");
    expect(run(tasks, "2026-12-09", rule).current).toBe(0);
    expect(run(tasks, "2026-12-06", rule).current).toBe(1);
  });
  it("does not award late completions, future plans or unscheduled work", () => {
    const tasks = [
      {
        ...task("1", "reading", "2026-12-02"),
        completedAt: new Date("2026-12-03T12:00:00+07:00"),
      },
      task("2", "listening", "2026-12-04"),
      { ...task("3", "reading", "2026-12-03"), scheduledDate: null },
    ];
    expect(run(tasks)).toMatchObject({ current: 0, dates: [] });
  });
  it("recalculates after completion undo and group membership edits", () => {
    const tasks = [
      task("1", "reading", "2026-12-02"),
      task("2", "listening", "2026-12-03"),
    ];
    expect(run(tasks).current).toBe(2);
    expect(
      run(
        tasks.map((item) =>
          item.id === "2" ? { ...item, completedAt: null } : item
        )
      ).current
    ).toBe(1);
    expect(
      run(tasks, undefined, { ...group, activityIds: ["listening"] }).current
    ).toBe(1);
  });
});
