import { describe, expect, it } from "vitest";
import { userPreferencesSchema } from "./auth";
import { reviewJournalSchema } from "./review-journal";
const entry = {
  kind: "task" as const,
  sourceId: "task-id",
  date: "2026-12-04",
  title: "Học",
  context: "Chưa xong",
  capturedAt: "2026-12-05T01:00:00Z",
};
describe("review journal persistence", () => {
  it("persists recoverable deletion markers and rejects invalid timestamps", () => {
    const journal = {
      entries: [{ ...entry, deletedAt: "2026-12-05T02:00:00Z" }],
      roadmapDates: {},
    };
    expect(reviewJournalSchema.parse(journal)).toEqual(journal);
    expect(
      reviewJournalSchema.safeParse({
        ...journal,
        entries: [{ ...entry, deletedAt: "yesterday" }],
      }).success
    ).toBe(false);
  });
  it("round-trips alongside all other preference modules", () => {
    const journal = {
      entries: [
        {
          ...entry,
          reason: "Bị ốm",
          nextStep: "Nghỉ rồi học tiếp",
          reviewedAt: "2026-12-05T01:00:00Z",
        },
      ],
      roadmapDates: { idea: "2026-12-05" },
    };
    const parsed = userPreferencesSchema.parse({
      themeMode: "dark",
      colorTheme: "default",
      fontFamily: "geist",
      activityLibrary: [],
      journeys30: [],
      reviewJournal: journal,
    });
    expect(parsed.reviewJournal).toEqual(journal);
    expect(parsed.journeys30).toEqual([]);
  });
  it("allows pending snapshots but requires a reason to mark reviewed", () => {
    expect(
      reviewJournalSchema.safeParse({ entries: [entry], roadmapDates: {} })
        .success
    ).toBe(true);
    expect(
      reviewJournalSchema.safeParse({
        entries: [
          { ...entry, reviewedAt: "2026-12-05T01:00:00Z", reason: " " },
        ],
        roadmapDates: {},
      }).success
    ).toBe(false);
  });
  it("rejects duplicate entries, invalid dates, and unbounded text", () => {
    for (const entries of [
      [entry, entry],
      [{ ...entry, date: "2026-02-30" }],
      [{ ...entry, reason: "x".repeat(1001) }],
    ])
      expect(
        reviewJournalSchema.safeParse({ entries, roadmapDates: {} }).success
      ).toBe(false);
    expect(
      reviewJournalSchema.safeParse({
        entries: [],
        roadmapDates: { idea: "yesterday" },
      }).success
    ).toBe(false);
  });
  it("requires a streak explanation before allowing restoration", () => {
    const at = "2026-12-05T01:00:00Z";
    expect(
      reviewJournalSchema.safeParse({
        entries: [{ ...entry, streakRestoredAt: at }],
        roadmapDates: {},
      }).success
    ).toBe(false);
    expect(
      reviewJournalSchema.safeParse({
        entries: [
          { ...entry, reason: "Ốm", reviewedAt: at, streakRestoredAt: at },
        ],
        roadmapDates: {},
      }).success
    ).toBe(false);
    expect(
      reviewJournalSchema.safeParse({
        entries: [
          {
            ...entry,
            kind: "streak",
            reason: "Ốm",
            reviewedAt: at,
            streakRestoredAt: at,
          },
        ],
        roadmapDates: {},
      }).success
    ).toBe(true);
  });
});
