import { describe, expect, it } from "vitest";
import type { Task, Idea, UserPreferences } from "@open-sunsama/types";
import {
  captureReviews,
  emptyReviewJournal,
  explainReviews,
  reviewCandidates,
  reviewKey,
  isReviewed,
  restoredStreakDates,
  setReviewDeleted,
} from "./review-journal";
import { groupedStreak } from "./grouped-streak";
const task = (id: string, date: string, completedAt: string | null = null) =>
  ({
    id,
    title: id,
    scheduledDate: date,
    completedAt,
    activityId: "study",
  }) as unknown as Task;
const prefs = {
  themeMode: "dark",
  colorTheme: "default",
  fontFamily: "geist",
  activityLibrary: [{ id: "study", title: "Học", streakEnabled: true }],
} as UserPreferences;
const scan = (tasks: Task[], preferences = prefs, ideas: Idea[] = []) =>
  reviewCandidates({
    tasks,
    ideas,
    preferences,
    today: "2026-12-05",
    zone: "Asia/Ho_Chi_Minh",
    from: "2026-12-01",
    to: "2026-12-05",
    capturedAt: "2026-12-05T12:00:00Z",
  });
describe("missed commitments", () => {
  it("keeps deleted snapshots hidden on rescans and restores them without changing tasks or recovered streaks", () => {
    const candidates = scan([task("past", "2026-12-04")]);
    const journal = explainReviews(
      emptyReviewJournal(),
      candidates,
      "Bị ốm",
      "Làm tiếp",
      "2026-12-05T01:00:00Z",
      true
    );
    const deleted = setReviewDeleted(
      journal,
      candidates,
      "2026-12-05T02:00:00Z"
    );
    expect(deleted.entries.every((e) => !!e.deletedAt)).toBe(true);
    const rescanned = scan([task("past", "2026-12-04")], {
      ...prefs,
      reviewJournal: deleted,
    });
    expect(rescanned).toEqual([]);
    expect(captureReviews(deleted, candidates).entries).toEqual(
      deleted.entries
    );
    expect(restoredStreakDates(deleted, "activity:study")).toEqual(
      restoredStreakDates(journal, "activity:study")
    );
    expect(setReviewDeleted(deleted, candidates).entries).toEqual(
      journal.entries
    );
  });
  it("waits until the local day has ended and ignores backlog/future tasks", () => {
    const items = scan([
      task("past", "2026-12-04"),
      task("today", "2026-12-05"),
      task("future", "2026-12-06"),
      { ...task("backlog", ""), scheduledDate: null },
    ]);
    expect(
      items.filter((i) => i.kind === "task").map((i) => i.sourceId)
    ).toEqual(["past"]);
  });
  it("keeps late completions accountable using the user timezone", () => {
    const items = scan([
      task("on-time", "2026-12-04", "2026-12-04T16:59:00Z"),
      task("late", "2026-12-04", "2026-12-04T17:01:00Z"),
    ]);
    expect(
      items.filter((i) => i.kind === "task").map((i) => i.sourceId)
    ).toEqual(["late"]);
  });
  it("tracks only opted-in habits, respects rest days, and detects an unplanned gap", () => {
    const preferences = {
      ...prefs,
      activityLibrary: [],
      streakGroups: [
        {
          id: "g",
          title: "Study group",
          activityIds: ["study"],
          dailyTarget: 1,
          weekdays: [1, 2, 3, 4, 5],
        },
      ],
    };
    const items = scan(
      [task("one", "2026-12-01", "2026-12-01T10:00:00Z")],
      preferences
    );
    expect(items.filter((i) => i.kind === "streak").map((i) => i.date)).toEqual(
      ["2026-12-04", "2026-12-03", "2026-12-02"]
    );
    expect(
      scan([task("one", "2026-12-01")], { ...prefs, activityLibrary: [] }).some(
        (i) => i.kind === "streak"
      )
    ).toBe(false);
  });
  it("does not call undated roadmap cards overdue", () => {
    const ideas = [
      { id: "idea", title: "Milestone", boardId: "board", completedAt: null },
    ] as Idea[];
    expect(scan([], prefs, ideas)).toHaveLength(0);
    const items = scan(
      [],
      {
        ...prefs,
        reviewJournal: { entries: [], roadmapDates: { idea: "2026-12-03" } },
      },
      ideas
    );
    expect(items.map((i) => i.kind)).toEqual(["roadmap"]);
  });
  it("preserves snapshots and explanations after a task moves or disappears", () => {
    const items = scan([task("past", "2026-12-04")]).filter(
      (i) => i.kind === "task"
    );
    let journal = captureReviews(emptyReviewJournal(), items);
    journal = explainReviews(
      journal,
      items,
      "Bị ốm",
      "Làm tiếp khi khỏe",
      "2026-12-05T12:00:00Z"
    );
    expect(isReviewed(journal.entries[0]!)).toBe(true);
    const refreshed = captureReviews(journal, []);
    expect(refreshed).toEqual(journal);
    expect(captureReviews(journal, items).entries).toHaveLength(1);
    expect(() =>
      explainReviews(journal, items, "  ", "", "2026-12-05T12:00:00Z")
    ).toThrow();
    expect(reviewKey(items[0]!)).toBe("task:past:2026-12-04");
  });
  it("can explain a full day without completing tasks or changing a streak", () => {
    const tasks = [task("a", "2026-12-04"), task("b", "2026-12-04")];
    const items = scan(tasks);
    const journal = explainReviews(
      emptyReviewJournal(),
      items,
      "Có việc gia đình",
      "",
      "2026-12-05T12:00:00Z"
    );
    expect(journal.entries.every(isReviewed)).toBe(true);
    expect(tasks.every((t) => !t.completedAt)).toBe(true);
    expect(scan(tasks).map(reviewKey)).toEqual(items.map(reviewKey));
  });
  it("restores continuity explicitly after an explanation without completing missed tasks", () => {
    const tasks = [
      task("one", "2026-12-01", "2026-12-01T10:00:00Z"),
      task("missed", "2026-12-02"),
      task("three", "2026-12-03", "2026-12-03T10:00:00Z"),
      task("four", "2026-12-04", "2026-12-04T10:00:00Z"),
    ];
    const group = {
      activityIds: ["study"],
      dailyTarget: 1,
      weekdays: [0, 1, 2, 3, 4, 5, 6],
    };
    const items = scan(tasks).filter(
      (i) => i.kind === "streak" && i.date === "2026-12-02"
    );
    expect(
      groupedStreak(group, tasks, "2026-12-05", "Asia/Ho_Chi_Minh").current
    ).toBe(2);
    const journal = explainReviews(
      emptyReviewJournal(),
      items,
      "Bị ốm",
      "",
      "2026-12-05T12:00:00Z",
      true
    );
    const restored = groupedStreak(
      group,
      tasks,
      "2026-12-05",
      "Asia/Ho_Chi_Minh",
      restoredStreakDates(journal, "activity:study")
    );
    expect(restored.current).toBe(4);
    expect(restored.longest).toBe(4);
    expect(restored.statusForDay("2026-12-02")).toBe("restored");
    expect(restored.progressForDay("2026-12-02").completed).toBe(0);
    expect(tasks[1]?.completedAt).toBeNull();
    expect(
      scan(tasks, { ...prefs, reviewJournal: journal }).filter(
        (i) => i.kind === "streak" && i.date === "2026-12-02"
      )
    ).toHaveLength(0);
    const revoked = explainReviews(
      journal,
      items,
      "Bị ốm",
      "",
      "2026-12-05T12:00:00Z",
      false
    );
    expect(restoredStreakDates(revoked, "activity:study")).toEqual([]);
    expect(revoked.entries[0]?.reason).toBe("Bị ốm");
  });
  it("does not restore future days, today or scheduled rest days", () => {
    const group = {
      activityIds: ["study"],
      dailyTarget: 1,
      weekdays: [1, 2, 3, 4, 5],
    };
    const report = groupedStreak(group, [], "2026-12-07", "UTC", [
      "2026-12-05",
      "2026-12-07",
      "2026-12-08",
    ]);
    expect(report.current).toBe(0);
    expect(report.statusForDay("2026-12-05")).toBe("rest");
  });
});
