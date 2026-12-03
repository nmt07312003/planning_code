import { describe, expect, it } from "vitest";
import { userPreferencesSchema } from "./auth";
const prefs = {
  themeMode: "system",
  colorTheme: "default",
  fontFamily: "geist",
};
const activePlant = {
  id: "one",
  name: "Mầm",
  kind: "flower",
  plantedAt: "2026-12-02T01:00:00Z",
  imageId: "7d139353-d1f0-446c-86fd-bd596cc64e18",
  targetDays: 3,
  targetWaterings: 10,
};
const garden = {
  dailyGoal: 4,
  dailyCap: 5,
  xpPerWater: 15,
  activePlant,
  harvests: [],
  tasks: [
    {
      id: "private",
      title: "Học",
      scheduledDate: "2026-12-02",
      notes: "Riêng mình",
      createdAt: "2026-12-02T00:00:00Z",
      completedAt: null,
    },
  ],
};
describe("isolated garden persistence", () => {
  it("keeps a self-created plant kind when saving and archiving", () => {
    const custom = { ...activePlant, kind: "custom", imageId: null };
    const archived = {
      ...custom,
      harvestedAt: "2026-12-20T01:00:00Z",
      waterings: 10,
      careDays: 3,
    };
    const result = userPreferencesSchema.parse({
      ...prefs,
      personalGarden: { ...garden, activePlant: custom, harvests: [archived] },
    });
    expect(result.personalGarden?.activePlant?.kind).toBe("custom");
    expect(result.personalGarden?.harvests[0]?.kind).toBe("custom");
  });
  it("persists independent plans, photo IDs, custom milestones and rewards", () => {
    expect(
      userPreferencesSchema.parse({ ...prefs, personalGarden: garden })
        .personalGarden
    ).toEqual(garden);
  });
  it("accepts legacy gardens without module tasks for a safe upgrade", () => {
    expect(
      userPreferencesSchema.parse({
        ...prefs,
        personalGarden: {
          resetHour: 4,
          dailyGoal: 1,
          activePlant: null,
          harvests: [],
        },
      }).personalGarden?.tasks
    ).toBeUndefined();
  });
  it("rejects invalid images, plan dates, caps and growth settings", () => {
    for (const change of [
      { dailyGoal: 0 },
      { dailyGoal: 6 },
      { dailyCap: 0 },
      { xpPerWater: 0 },
      { activePlant: { ...activePlant, imageId: "../../secret" } },
      { activePlant: { ...activePlant, targetDays: 0 } },
      { tasks: [{ ...garden.tasks[0], scheduledDate: "2026-02-30" }] },
    ])
      expect(
        userPreferencesSchema.safeParse({
          ...prefs,
          personalGarden: { ...garden, ...change },
        }).success
      ).toBe(false);
  });
  it("preserves archived photo and XP snapshot", () => {
    const archived = {
      ...activePlant,
      harvestedAt: "2026-12-20T01:00:00Z",
      waterings: 21,
      careDays: 7,
      xp: 315,
    };
    expect(
      userPreferencesSchema.parse({
        ...prefs,
        personalGarden: { ...garden, activePlant: null, harvests: [archived] },
      }).personalGarden?.harvests[0]
    ).toEqual(archived);
  });
});
