import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DeferredDeletionQueue,
  getDeletionQueue,
  visibleTasks,
  visibleBlocks,
} from "./deferred-deletion";

describe("calendar deletion grace period", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  const item = (key: string) => ({
    key,
    title: key,
    taskId: key,
    blockId: `block-${key}`,
  });

  it("undo at the deadline preserves all original server data without a request", async () => {
    const queue = new DeferredDeletionQueue();
    const execute = vi.fn();
    queue.add(item("a"), execute, vi.fn(), vi.fn());
    await vi.advanceTimersByTimeAsync(7999);
    expect(queue.undo("a")).toBe(true);
    await vi.advanceTimersByTimeAsync(10000);
    expect(execute).not.toHaveBeenCalled();
    expect(queue.getSnapshot()).toEqual([]);
  });

  it("commits once and rejects undo once the server request has started", async () => {
    const queue = new DeferredDeletionQueue();
    let resolve!: () => void;
    const execute = vi.fn(
      () =>
        new Promise<void>((done) => {
          resolve = done;
        })
    );
    queue.add(item("a"), execute, vi.fn(), vi.fn());
    expect(queue.add(item("a"), execute, vi.fn(), vi.fn())).toBe(false);
    await vi.advanceTimersByTimeAsync(8000);
    expect(queue.getSnapshot()[0]?.phase).toBe("deleting");
    expect(queue.undo("a")).toBe(false);
    resolve();
    await vi.advanceTimersByTimeAsync(0);
    expect(execute).toHaveBeenCalledTimes(1);
    expect(queue.getSnapshot()).toEqual([]);
  });

  it("keeps concurrent removals independent and reports a failed deletion", async () => {
    const queue = new DeferredDeletionQueue();
    const error = new Error("Network unavailable");
    const failed = vi.fn();
    const first = vi.fn();
    const listener = vi.fn();
    const unsubscribe = queue.subscribe(listener);
    queue.add(item("a"), first, failed, vi.fn());
    queue.add(
      item("b"),
      async () => {
        throw error;
      },
      failed,
      vi.fn()
    );
    queue.undo("a");
    unsubscribe(); // A route change must not cancel a user's pending deletion.
    await vi.advanceTimersByTimeAsync(8000);
    expect(first).not.toHaveBeenCalled();
    expect(failed).toHaveBeenCalledWith(error);
    expect(listener).toHaveBeenCalledTimes(3);
    expect(queue.getSnapshot()).toEqual([]);
  });
});

it("shares pending removals across views of one cache, with full undo and same-title safety", () => {
  vi.useFakeTimers();
  const cache = {};
  const dashboard = getDeletionQueue(cache);
  const board = getDeletionQueue(cache);
  expect(board).toBe(dashboard);
  expect(getDeletionQueue({})).not.toBe(board);
  const tasks = [
    { id: "a", title: "Làm việc" },
    { id: "b", title: "Làm việc" },
  ];
  const blocks = [
    { id: "am", taskId: "a" },
    { id: "pm", taskId: "a" },
    { id: "other", taskId: "b" },
  ];
  dashboard.add(
    { key: "task:a", taskId: "a", blockId: "am", title: "Làm việc" },
    vi.fn(),
    vi.fn(),
    vi.fn()
  );
  expect(
    visibleTasks(tasks, board.getSnapshot()).map((task) => task.id)
  ).toEqual(["b"]);
  expect(
    visibleBlocks(blocks, board.getSnapshot()).map((block) => block.id)
  ).toEqual(["other"]);
  expect(tasks).toHaveLength(2); // Refetches and undo retain the original complete records.
  board.undo("task:a");
  expect(visibleTasks(tasks, dashboard.getSnapshot())).toBe(tasks);
  expect(visibleBlocks(blocks, dashboard.getSnapshot())).toBe(blocks);
  vi.useRealTimers();
});

it("removing only a time block keeps its linked task visible", () => {
  const pending = [
    {
      key: "block:am",
      taskId: null,
      blockId: "am",
      title: "Study",
      phase: "waiting" as const,
    },
  ];
  const tasks = [{ id: "a" }];
  expect(visibleTasks(tasks, pending)).toBe(tasks);
  expect(
    visibleBlocks(
      [
        { id: "am", taskId: "a" },
        { id: "pm", taskId: "a" },
      ],
      pending
    )
  ).toEqual([{ id: "pm", taskId: "a" }]);
});
