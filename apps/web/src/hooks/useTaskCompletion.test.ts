import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { Task } from "@open-sunsama/types";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  complete: vi.fn(),
  uncomplete: vi.fn(),
  update: vi.fn(),
  record: vi.fn(),
  toast: vi.fn(),
}));
vi.mock("@/lib/api", () => ({
  getApi: () => ({
    tasks: {
      complete: mocks.complete,
      uncomplete: mocks.uncomplete,
      update: mocks.update,
    },
  }),
}));
vi.mock("@/hooks/useUndoRedo", () => ({
  useUndoRedo: () => ({ record: mocks.record }),
}));
vi.mock("@/hooks/use-toast", () => ({ toast: mocks.toast }));
vi.mock("@/lib/analytics", () => ({ trackGoal: vi.fn() }));

import { useCompleteTask, taskKeys } from "./useTasks";

const NOW = new Date("2026-12-08T12:00:00+07:00");
const TASK_ID = "planned-task";
const searchKey = ["tasks", "search", "infinite", "reading"];
let client: QueryClient;
let serverTask: Task;

function seed(day: string | null, completed = false, detail = true) {
  serverTask = {
    id: TASK_ID,
    userId: "owner",
    title: "Reading",
    notes: null,
    scheduledDate: day,
    completedAt: completed ? new Date("2026-12-07T12:00:00+07:00") : null,
    priority: "P2",
    position: 0,
    estimatedMins: 30,
    actualMins: 12,
    timerStartedAt: null,
    createdAt: NOW,
    updatedAt: NOW,
  } as Task;
  if (detail) client.setQueryData(taskKeys.detail(TASK_ID), serverTask);
  client.setQueryData(taskKeys.list({ scheduledDate: day }), [serverTask]);
  client.setQueryData(
    taskKeys.list({
      scheduledDateFrom: "2026-12-07",
      scheduledDateTo: "2026-12-13",
    }),
    [serverTask]
  );
  client.setQueryData(
    taskKeys.list({ scheduledDate: "2026-12-08" }),
    day === "2026-12-08" ? [serverTask] : []
  );
  client.setQueryData(searchKey, {
    pages: [{ data: [serverTask] }],
    pageParams: [1],
  });
}

function mutation() {
  let result: ReturnType<typeof useCompleteTask> | undefined;
  function Probe() {
    result = useCompleteTask();
    return null;
  }
  renderToString(
    createElement(QueryClientProvider, { client }, createElement(Probe))
  );
  return result!;
}

function expectPlannedDay(day: string | null) {
  const detail = client.getQueryData<Task>(taskKeys.detail(TASK_ID));
  if (detail) expect(detail.scheduledDate).toBe(day);
  for (const [, list] of client.getQueriesData<Task[]>({
    queryKey: taskKeys.lists(),
  })) {
    for (const task of list ?? []) {
      if (task.id === TASK_ID) expect(task.scheduledDate).toBe(day);
    }
  }
  const search = client.getQueryData<{ pages: { data: Task[] }[] }>(searchKey)!;
  expect(search.pages[0]!.data[0]!.scheduledDate).toBe(day);
  expect(serverTask.scheduledDate).toBe(day);
  expect(mocks.update).not.toHaveBeenCalled();
  if (day !== "2026-12-08") {
    expect(
      client.getQueryData(taskKeys.list({ scheduledDate: "2026-12-08" }))
    ).toEqual([]);
  }
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  client = new QueryClient({
    defaultOptions: { mutations: { retry: false }, queries: { retry: false } },
  });
  mocks.complete.mockImplementation(async () => {
    serverTask = { ...serverTask, completedAt: NOW, timerStartedAt: null };
    return serverTask;
  });
  mocks.uncomplete.mockImplementation(async () => {
    serverTask = { ...serverTask, completedAt: null };
    return serverTask;
  });
  mocks.update.mockRejectedValue(
    new Error("Completion must not reschedule a task")
  );
});

afterEach(() => {
  client.clear();
  vi.useRealTimers();
});

describe("completion preserves the planned day", () => {
  it.each(["2026-12-07", "2026-12-08", "2026-12-09", null])(
    "keeps %s in detail, day, week and search caches while pending and after saving",
    async (day) => {
      seed(day);
      let finish!: () => void;
      mocks.complete.mockImplementation(
        () =>
          new Promise<Task>((resolve) => {
            finish = () => {
              serverTask = { ...serverTask, completedAt: NOW };
              resolve(serverTask);
            };
          })
      );
      const pending = mutation().mutateAsync({ id: TASK_ID, completed: true });
      await vi.waitFor(() =>
        expect(mocks.complete).toHaveBeenCalledWith(TASK_ID)
      );
      expectPlannedDay(day);
      const optimisticAt = client.getQueryData<Task>(
        taskKeys.detail(TASK_ID)
      )?.completedAt;
      expect(optimisticAt?.getTime()).toBeGreaterThanOrEqual(NOW.getTime());
      expect(optimisticAt?.getTime()).toBeLessThan(NOW.getTime() + 1000);
      finish();
      expect((await pending).completedAt).toEqual(NOW);
      expectPlannedDay(day);
    }
  );

  it("works when the task only exists in list caches", async () => {
    seed("2026-12-07", false, false);
    await mutation().mutateAsync({ id: TASK_ID, completed: true });
    expectPlannedDay("2026-12-07");
  });

  it.each([true, false])(
    "undo and redo only toggle completion (%s)",
    async (completed) => {
      seed("2026-12-07", !completed);
      await mutation().mutateAsync({ id: TASK_ID, completed });
      const entry = mocks.record.mock.calls[0]![0] as {
        undo: () => Promise<void>;
        redo: () => Promise<void>;
      };
      expectPlannedDay("2026-12-07");
      await entry.undo();
      expect(!!serverTask.completedAt).toBe(!completed);
      expectPlannedDay("2026-12-07");
      await entry.redo();
      expect(!!serverTask.completedAt).toBe(completed);
      expectPlannedDay("2026-12-07");
    }
  );

  it("rolls all cached copies back after a failed completion without moving the task", async () => {
    seed("2026-12-07");
    mocks.complete.mockRejectedValueOnce(new Error("offline"));
    await expect(
      mutation().mutateAsync({ id: TASK_ID, completed: true })
    ).rejects.toThrow("offline");
    expectPlannedDay("2026-12-07");
    expect(
      client.getQueryData<Task>(taskKeys.detail(TASK_ID))?.completedAt
    ).toBeNull();
    const list = client.getQueryData<Task[]>(
      taskKeys.list({ scheduledDate: "2026-12-07" })
    )!;
    expect(list[0]!.completedAt).toBeNull();
    const search = client.getQueryData<{ pages: { data: Task[] }[] }>(
      searchKey
    )!;
    expect(search.pages[0]!.data[0]!.completedAt).toBeNull();
  });
});
