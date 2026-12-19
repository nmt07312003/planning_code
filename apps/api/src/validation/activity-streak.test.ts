import { describe, expect, it } from "vitest";
import { createTaskSchema, updateTaskSchema } from "./tasks";
import { userPreferencesSchema } from "./auth";
import { assertLibraryActivity } from "../routes/tasks";

describe("activity streak persistence", () => {
  it("rejects an activity outside the authenticated owner's library", () => {
    expect(() => assertLibraryActivity({ activityLibrary: [{ id: "mine" }] }, "mine")).not.toThrow();
    expect(() => assertLibraryActivity({ activityLibrary: [{ id: "mine" }] }, "another-users-activity")).toThrow("This activity is missing from your library");
    expect(() => assertLibraryActivity(null, "mine")).toThrow();
  });
  const preferences = {
    themeMode: "system",
    colorTheme: "default",
    fontFamily: "geist",
  };
  const activity = {
    id: "study",
    title: "Học",
    estimatedMins: 45,
    color: "#6366F1",
  };
  it("retains opt-in flags and leaves old activities untracked", () => {
    const result = userPreferencesSchema.parse({
      ...preferences,
      activityLibrary: [
        { ...activity, streakEnabled: true },
        { ...activity, id: "bath", streakEnabled: false },
        { ...activity, id: "old" },
      ],
    });
    expect(result.activityLibrary?.map((a) => a.streakEnabled)).toEqual([
      true,
      false,
      undefined,
    ]);
    expect(
      userPreferencesSchema.safeParse({
        ...preferences,
        activityLibrary: [{ ...activity, streakEnabled: "yes" }],
      }).success
    ).toBe(false);
  });
  it("preserves associations on create and permits explicit unlink on update", () => {
    expect(
      createTaskSchema.parse({ title: "Học", activityId: "study" }).activityId
    ).toBe("study");
    expect(
      createTaskSchema.parse({ title: "Manual" }).activityId
    ).toBeUndefined();
    expect(updateTaskSchema.parse({ activityId: null }).activityId).toBeNull();
    for (const activityId of ["", "x".repeat(65), 42]) {
      expect(
        createTaskSchema.safeParse({ title: "Test", activityId }).success
      ).toBe(false);
      expect(updateTaskSchema.safeParse({ activityId }).success).toBe(false);
    }
  });
});
