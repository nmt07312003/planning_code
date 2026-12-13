import { describe, expect, it } from "vitest";
import {
  journeyDays,
  toggleJourneyDay,
  getJourneys30,
  updateJourney30,
  editJourney30,
  extendJourney30,
} from "./journey30";

describe("manual 30-day journey", () => {
  const journey = {
    title: "Mỗi ngày một chút",
    startDate: "2026-12-20",
    checkedDates: [] as string[],
  };
  it("extends the same journey repeatedly while preserving old check-ins and identity", () => {
    const original = {
      ...journey,
      id: "same",
      checkedDates: ["2026-12-20", "2027-01-18"],
    };
    const extended = extendJourney30(original, 15);
    expect(extended).toMatchObject({ ...original, durationDays: 45 });
    const checked = toggleJourneyDay(extended, "2027-01-19", "2027-01-19");
    expect(checked.checkedDates).toContain("2027-01-19");
    const next = extendJourney30(
      { ...extended, checkedDates: checked.checkedDates },
      30
    );
    expect(next.durationDays).toBe(75);
    expect(next.checkedDates).toEqual(checked.checkedDates);
    expect(journeyDays(next, "2027-01-19")).toHaveLength(75);
    expect(editJourney30(next, "Renamed", next.startDate).checkedDates).toEqual(
      next.checkedDates
    );
    expect(original.checkedDates).toHaveLength(2);
  });
  it("edits names without losing checks, and only drops dates outside a changed window", () => {
    const item = {
      ...journey,
      id: "stable-id",
      checkedDates: ["2026-12-20", "2026-12-21"],
    };
    expect(editJourney30(item, "New name", item.startDate)).toEqual({
      ...item,
      title: "New name",
    });
    expect(editJourney30(item, "Shift", "2026-12-21")).toEqual({
      ...item,
      title: "Shift",
      startDate: "2026-12-21",
      checkedDates: ["2026-12-21"],
    });
  });
  it("spans months and years, enables only elapsed days", () => {
    const days = journeyDays(journey, "2026-12-21");
    expect(days).toHaveLength(30);
    expect(days[29]!.date).toBe("2027-01-18");
    expect(days.filter((day) => !day.future)).toHaveLength(2);
    expect(days[1]!.today).toBe(true);
  });
  it("checks and unchecks manually without any tasks", () => {
    const checked = toggleJourneyDay(journey, "2026-12-20", "2026-12-21");
    expect(checked.checkedDates).toEqual(["2026-12-20"]);
    expect(journey.checkedDates).toEqual([]);
    expect(
      toggleJourneyDay(checked, "2026-12-20", "2026-12-21").checkedDates
    ).toEqual([]);
  });
  it("rejects future and out-of-range clicks", () => {
    for (const date of ["2026-12-19", "2026-12-22", "2027-01-19"]) {
      expect(toggleJourneyDay(journey, date, "2026-12-21")).toBe(journey);
    }
  });
  it("keeps the old journey and all checks when adding another", () => {
    const legacy = { ...journey, checkedDates: ["2026-12-20"] };
    const items = [
      ...getJourneys30({ journey30: legacy }),
      { ...journey, id: "second" },
    ];
    expect(items[0]).toEqual({ ...legacy, id: "legacy-journey30" });
    const updated = updateJourney30(items, "second", (item) => ({
      ...item,
      ...toggleJourneyDay(item, "2026-12-21", "2026-12-21"),
    }));
    expect(updated[0]!.checkedDates).toEqual(["2026-12-20"]);
    expect(updated[1]!.checkedDates).toEqual(["2026-12-21"]);
  });
  it("never resurrects a deleted legacy journey when the saved array is empty", () => {
    expect(getJourneys30({ journey30: journey, journeys30: [] })).toEqual([]);
    const items = [
      { ...journey, id: "one" },
      { ...journey, id: "two" },
    ];
    expect(items.filter((item) => item.id !== "one")).toEqual([items[1]]);
    expect(getJourneys30(null)).toEqual([]);
  });
});
