import { describe, expect, it } from "vitest";
import { journey30Schema, journeys30Schema } from "./journey30";
import { userPreferencesSchema } from "./auth";

describe("30-day check-in preferences", () => {
  const journey = {
    title: "Hành trình",
    startDate: "2026-12-20",
    checkedDates: ["2026-12-20", "2027-01-18"],
  };
  it("persists extended durations and checks after day 30 while retaining legacy boundaries", () => {
    const extended = {
      ...journey,
      durationDays: 60,
      checkedDates: [...journey.checkedDates, "2027-02-17"],
    };
    expect(journey30Schema.parse(extended)).toEqual(extended);
    expect(
      journey30Schema.safeParse({ ...extended, durationDays: 30 }).success
    ).toBe(false);
    expect(
      journey30Schema.safeParse({ ...extended, durationDays: 29 }).success
    ).toBe(false);
    expect(
      journey30Schema.safeParse({ ...extended, durationDays: 60.5 }).success
    ).toBe(false);
  });
  it("round trips alongside existing preferences", () => {
    const prefs = {
      themeMode: "light",
      colorTheme: "default",
      fontFamily: "geist",
      journey30: journey,
      streakGroups: [],
    };
    expect(userPreferencesSchema.parse(prefs).journey30).toEqual(journey);
    expect(
      userPreferencesSchema.parse({ ...prefs, journey30: undefined }).journey30
    ).toBeUndefined();
  });
  it("rejects invalid dates, duplicates and dates outside the journey", () => {
    for (const dates of [
      ["2026-12-19"],
      ["2027-01-19"],
      ["2026-12-20", "2026-12-20"],
      ["2026-02-30"],
    ]) {
      expect(
        journey30Schema.safeParse({ ...journey, checkedDates: dates }).success
      ).toBe(false);
    }
    expect(
      journey30Schema.safeParse({ ...journey, startDate: "2026-02-30" }).success
    ).toBe(false);
  });
  it("persists several independent journeys and accepts deleting the last one", () => {
    const journeys30 = [
      { ...journey, id: "old" },
      { ...journey, id: "new" },
    ];
    expect(
      userPreferencesSchema.parse({
        themeMode: "light",
        colorTheme: "default",
        fontFamily: "geist",
        journeys30,
      }).journeys30
    ).toEqual(journeys30);
    expect(journeys30Schema.parse([])).toEqual([]);
    expect(
      journeys30Schema.safeParse([journeys30[0], journeys30[0]]).success
    ).toBe(false);
    expect(
      journeys30Schema.safeParse(
        Array.from({ length: 31 }, (_, id) => ({ ...journey, id: String(id) }))
      ).success
    ).toBe(false);
  });
});
