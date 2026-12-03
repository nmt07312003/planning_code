import type { QueryClient, InfiniteData } from "@tanstack/react-query";
import type { Task, TimeBlock } from "@open-sunsama/types";
import type { TaskRangeData } from "./kanban-range-seed";
import { taskKeys, timeBlockKeys } from "./query-keys";

type TaskPage = {
  data: Task[];
  meta?: { total: number; [key: string]: unknown };
};

/** Purge inactive caches too, so returning to another screen cannot revive a deleted task. */
export function purgeDeletedTask(client: QueryClient, id: string) {
  client.removeQueries({ queryKey: taskKeys.detail(id) });
  client.setQueriesData<Task[]>({ queryKey: taskKeys.lists() }, (old) =>
    old?.filter((task) => task.id !== id)
  );
  client.setQueriesData<TaskRangeData>(
    { queryKey: taskKeys.rangeAll() },
    (old) => {
      if (!old) return old;
      const subtasks = { ...old.subtasksByTaskId };
      delete subtasks[id];
      return {
        ...old,
        tasks: old.tasks.filter((task) => task.id !== id),
        subtasksByTaskId: subtasks,
      };
    }
  );
  client.setQueriesData<InfiniteData<TaskPage>>(
    { queryKey: ["tasks", "search", "infinite"] },
    (old) => {
      if (!old) return old;
      const removed = old.pages.some((page) =>
        page.data.some((task) => task.id === id)
      );
      if (!removed) return old;
      return {
        ...old,
        pages: old.pages.map((page) => ({
          ...page,
          data: page.data.filter((task) => task.id !== id),
          ...(page.meta
            ? {
                meta: { ...page.meta, total: Math.max(0, page.meta.total - 1) },
              }
            : {}),
        })),
      };
    }
  );
  client.setQueriesData<TimeBlock[]>(
    { queryKey: timeBlockKeys.lists() },
    (old) => old?.filter((block) => block.taskId !== id)
  );
  for (const [key, block] of client.getQueriesData<TimeBlock>({
    queryKey: timeBlockKeys.details(),
  })) {
    if (block?.taskId === id)
      client.removeQueries({ queryKey: key, exact: true });
  }
}
