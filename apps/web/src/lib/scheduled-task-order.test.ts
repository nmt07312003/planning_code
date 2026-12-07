import { expect, it } from "vitest";
import { compareScheduledTasks } from "./scheduled-task-order";

it("places a late-created 16:45 task before the existing 20:00 task", () => {
  const tasks = [
    { id: "evening", position: 0 },
    { id: "reading", position: 1 },
    { id: "afternoon", position: 2 },
    { id: "unscheduled", position: 3 },
  ];
  const starts = new Map([
    ["evening", new Date("2026-12-07T20:00:00+07:00")],
    ["reading", new Date("2026-12-07T23:00:00+07:00")],
    ["afternoon", new Date("2026-12-07T16:45:00+07:00")],
  ]);
  expect(
    [...tasks]
      .sort((a, b) => compareScheduledTasks(a, b, starts))
      .map((t) => t.id)
  ).toEqual(["afternoon", "evening", "reading", "unscheduled"]);
  expect(tasks[0]?.id).toBe("evening");
});

it("preserves manual order for equal starts and unscheduled tasks", () => {
  const tasks = [
    { id: "b", position: 2 },
    { id: "a", position: 1 },
  ];
  expect(
    [...tasks]
      .sort((a, b) => compareScheduledTasks(a, b, new Map()))
      .map((t) => t.id)
  ).toEqual(["a", "b"]);
});
