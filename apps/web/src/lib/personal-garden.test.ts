import { describe, expect, it } from "vitest";
import type { GardenPlant, GardenTask } from "@open-sunsama/types";
import {
  DEFAULT_GARDEN,
  gardenStats,
  normalizeGarden,
  upsertGardenTask,
  deleteGardenPlant,
  restoreGardenPlant,
} from "./personal-garden";
const zone = "Asia/Saigon",
  plant: GardenPlant = {
    id: "plant",
    name: "Mầm",
    kind: "flower",
    plantedAt: "2026-11-20T00:00:00Z",
  };
const task = (id: string, date: string | null): GardenTask => ({
  id,
  title: id,
  scheduledDate: "2026-12-02",
  createdAt: "2026-11-20T00:00:00Z",
  completedAt: date,
});
const stats = (
  tasks: GardenTask[],
  date = "2026-12-02T12:00:00+07:00",
  settings = DEFAULT_GARDEN,
  p = plant
) => gardenStats(p, tasks, new Date(date), zone, settings);
describe("isolated nbteaa plans", () => {
  it("deletes/restores only the selected plant while preserving plans and care history", () => {
    const memory = {
      ...plant,
      id: "memory",
      harvestedAt: "2026-12-01T00:00:00Z",
      waterings: 15,
      careDays: 7,
      xp: 300,
    };
    const current = {
      ...DEFAULT_GARDEN,
      activePlant: plant,
      harvests: [memory],
      tasks: [task("plan", "2026-12-02T12:00:00+07:00")],
    };
    const removed = deleteGardenPlant(current, { source: "active", plant });
    expect(removed.garden.activePlant).toBeNull();
    expect(removed.garden.tasks).toBe(current.tasks);
    expect(removed.garden.harvests).toBe(current.harvests);
    expect(current.activePlant).toBe(plant);
    expect(restoreGardenPlant(removed.garden, removed.deleted)).toEqual(
      current
    );
    expect(() => restoreGardenPlant(current, removed.deleted)).toThrow();
    expect(() =>
      deleteGardenPlant(current, {
        source: "active",
        plant: { ...plant, id: "stale" },
      })
    ).toThrow();
    const erasedMemory = deleteGardenPlant(current, {
      source: "harvest",
      plant: memory,
    });
    expect(erasedMemory.garden.activePlant).toBe(plant);
    expect(erasedMemory.garden.harvests).toEqual([]);
    expect(erasedMemory.garden.tasks).toBe(current.tasks);
    expect(
      restoreGardenPlant(erasedMemory.garden, erasedMemory.deleted)
    ).toEqual(current);
  });
  it("starts with its own empty task list and keeps other garden data", () => {
    expect(normalizeGarden().tasks).toEqual([]);
    expect(
      normalizeGarden({ ...DEFAULT_GARDEN, resetHour: 4, activePlant: plant })
    ).toMatchObject({ resetHour: 0, activePlant: plant, tasks: [] });
  });
  it("creates and edits module plans without mutating another task list or losing completion", () => {
    const globalTasks = [task("global", null)];
    const current = upsertGardenTask(
      DEFAULT_GARDEN,
      {
        id: "module",
        title: "  Học  ",
        scheduledDate: "2026-12-02",
        notes: "Một chút thôi",
      },
      "2026-12-02T00:00:00Z"
    );
    expect(DEFAULT_GARDEN.tasks).toEqual([]);
    expect(globalTasks).toHaveLength(1);
    expect(current.tasks?.[0]).toMatchObject({
      id: "module",
      title: "Học",
      notes: "Một chút thôi",
    });
    const done = {
      ...current,
      tasks: [{ ...current.tasks![0]!, completedAt: "2026-12-02T01:00:00Z" }],
    };
    const updated = upsertGardenTask(
      done,
      { id: "module", title: "Đọc", scheduledDate: "2026-12-03" },
      "2026-12-02T02:00:00Z"
    );
    expect(updated.tasks).toHaveLength(1);
    expect(updated.tasks?.[0]).toMatchObject({
      title: "Đọc",
      completedAt: "2026-12-02T01:00:00Z",
      createdAt: "2026-12-02T00:00:00Z",
    });
  });
  it("counts only the supplied module plans after planting, ignoring future and hidden completions", () => {
    expect(
      stats([
        task("a", "2026-12-02T10:00:00+07:00"),
        task("b", null),
        task("old", "2026-11-19T10:00:00Z"),
        task("future", "2026-12-03T10:00:00Z"),
        {
          ...task("hidden", "2026-12-02T11:00:00+07:00"),
          deletedAt: "2026-12-02T11:30:00+07:00",
        },
      ])
    ).toMatchObject({ waterings: 1, xp: 20, todayWater: 1 });
  });
  it("uses normal local calendar days with no 4am reset", () => {
    const tasks = [
      task("one", "2026-12-01T23:59:59+07:00"),
      task("two", "2026-12-02T00:00:00+07:00"),
    ];
    expect(stats(tasks)).toMatchObject({
      careDays: 2,
      streak: 2,
      todayWater: 1,
    });
    expect(stats(tasks, "2026-12-02T03:00:00+07:00")).toMatchObject({
      today: "2026-12-02",
      todayWater: 1,
    });
  });
  it("supports custom daily targets, caps, XP and plant milestones", () => {
    const tasks = Array.from({ length: 6 }, (_, i) =>
      task(String(i), "2026-12-02T10:00:00+07:00")
    );
    expect(
      stats(
        tasks,
        undefined,
        { ...DEFAULT_GARDEN, dailyGoal: 4, dailyCap: 5, xpPerWater: 7 },
        { ...plant, kind: "custom", targetDays: 1, targetWaterings: 4 }
      )
    ).toMatchObject({
      todayWater: 5,
      waterings: 5,
      xp: 35,
      careDays: 1,
      ready: true,
    });
    expect(stats([...tasks, tasks[0]!])).toMatchObject({
      waterings: 3,
      xp: 60,
      ready: false,
    });
  });
  it("recalculates undo and restored plans without allowing duplicate credit", () => {
    const t = task("one", "2026-12-02T10:00:00+07:00");
    expect(stats([t, t]).xp).toBe(20);
    expect(stats([{ ...t, completedAt: null }]).xp).toBe(0);
    expect(stats([{ ...t, deletedAt: "2026-12-02T11:00:00Z" }]).xp).toBe(0);
    expect(stats([{ ...t, deletedAt: null }]).xp).toBe(20);
  });
  it("keeps earned XP when days are missed while moisture and streak decline", () => {
    const tasks = [task("one", "2026-12-01T10:00:00+07:00")];
    const wet = stats(tasks, "2026-12-01T12:00:00+07:00"),
      dry = stats(tasks, "2026-12-04T12:00:00+07:00");
    expect(wet.moisture).toBe(100);
    expect(dry.moisture).toBeLessThan(wet.moisture);
    expect(dry.xp).toBe(wet.xp);
    expect(dry.progress).toBe(wet.progress);
    expect(dry.streak).toBe(0);
  });
});
