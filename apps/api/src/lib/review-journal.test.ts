import { expect, it } from "vitest";
import { retainReviewJournal } from "./review-journal";
it("keeps the journal when an older client saves unrelated preferences", () => {
  const saved = { entries: [], roadmapDates: { idea: "2026-12-05" } };
  const theme = {
    themeMode: "light" as const,
    colorTheme: "default",
    fontFamily: "geist",
  };
  expect(retainReviewJournal(theme, saved).reviewJournal).toEqual(saved);
  expect(
    retainReviewJournal(
      { ...theme, reviewJournal: { entries: [], roadmapDates: {} } },
      saved
    ).reviewJournal?.roadmapDates
  ).toEqual({});
});
