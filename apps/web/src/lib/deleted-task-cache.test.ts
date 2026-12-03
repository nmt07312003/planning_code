import { QueryClient } from "@tanstack/react-query";
import { expect, it } from "vitest";
import { purgeDeletedTask } from "./deleted-task-cache";
import { taskKeys, timeBlockKeys } from "./query-keys";

it("purges the deleted id from inactive day/range/search caches and all linked blocks", () => {
  const client = new QueryClient();
  const tasks = [
    { id: "delete", title: "Study" },
    { id: "keep", title: "Study", notes: "Keep my notes" },
  ];
  const rangeKey = taskKeys.range("2026-12-01", "2026-12-31");
  const searchKey = ["tasks", "search", "infinite", { query: "Study" }];
  const blockKey = timeBlockKeys.list({ date: "2026-12-07" });
  const listKey = taskKeys.list({ scheduledDate: "2026-12-07" });
  client.setQueryData(listKey, tasks);
  client.setQueryData(taskKeys.detail("delete"), tasks[0]);
  client.setQueryData(rangeKey, {
    tasks,
    subtasksByTaskId: { delete: [{ id: "sub" }], keep: [{ id: "kept-sub" }] },
    truncated: false,
  });
  client.setQueryData(searchKey, {
    pages: [{ data: tasks, meta: { total: 2, page: 1, totalPages: 1 } }],
    pageParams: [1],
  });
  client.setQueryData(blockKey, [
    { id: "am", taskId: "delete" },
    { id: "pm", taskId: "delete" },
    { id: "other", taskId: "keep" },
  ]);
  client.setQueryData(timeBlockKeys.detail("pm"), {
    id: "pm",
    taskId: "delete",
  });
  purgeDeletedTask(client, "delete");
  expect(client.getQueryData(listKey)).toEqual([tasks[1]]);
  expect(client.getQueryData(taskKeys.detail("delete"))).toBeUndefined();
  expect(client.getQueryData(rangeKey)).toMatchObject({
    tasks: [tasks[1]],
    subtasksByTaskId: { keep: [{ id: "kept-sub" }] },
  });
  expect(
    client.getQueryData<{ subtasksByTaskId: object }>(rangeKey)
      ?.subtasksByTaskId
  ).not.toHaveProperty("delete");
  expect(client.getQueryData(searchKey)).toMatchObject({
    pages: [{ data: [tasks[1]], meta: { total: 1 } }],
  });
  expect(client.getQueryData(blockKey)).toEqual([
    { id: "other", taskId: "keep" },
  ]);
  expect(client.getQueryData(timeBlockKeys.detail("pm"))).toBeUndefined();
  // Repeated completion / realtime notifications must not remove another record.
  purgeDeletedTask(client, "delete");
  expect(client.getQueryData(searchKey)).toMatchObject({
    pages: [{ data: [tasks[1]], meta: { total: 1 } }],
  });
  client.clear();
});
