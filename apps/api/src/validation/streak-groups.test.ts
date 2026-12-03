import { expect, it } from "vitest";
import { userPreferencesSchema } from "./auth";
const prefs = {
  themeMode: "system",
  colorTheme: "default",
  fontFamily: "geist",
};
const group = {
  id: "english",
  title: " Học tiếng Anh ",
  activityIds: ["reading", "listening"],
};
it("persists grouped streaks with safe defaults and preserves old preferences", () => {
  expect(userPreferencesSchema.parse(prefs)).not.toHaveProperty("streakGroups");
  const parsed = userPreferencesSchema.parse({
    ...prefs,
    streakGroups: [group],
  });
  expect(parsed.streakGroups?.[0]).toMatchObject({
    title: "Học tiếng Anh",
    dailyTarget: 1,
    weekdays: [0, 1, 2, 3, 4, 5, 6],
    enabled: true,
    activityIds: group.activityIds,
  });
});
it("rejects invalid targets, empty or duplicate memberships and invalid weekdays", () => {
  for (const patch of [
    { activityIds: [] },
    { activityIds: ["reading", "reading"] },
    { dailyTarget: 0 },
    { dailyTarget: 1.5 },
    { dailyTarget: 21 },
    { weekdays: [] },
    { weekdays: [7] },
    { weekdays: [1, 1] },
    { title: " " },
  ]) {
    expect(
      userPreferencesSchema.safeParse({
        ...prefs,
        streakGroups: [{ ...group, ...patch }],
      }).success
    ).toBe(false);
  }
  expect(
    userPreferencesSchema.safeParse({ ...prefs, streakGroups: [group, group] })
      .success
  ).toBe(false);
});
