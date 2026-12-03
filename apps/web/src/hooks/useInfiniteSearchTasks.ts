import { useInfiniteQuery, type InfiniteData } from "@tanstack/react-query";
import { useCallback } from "react";
import type { Task, TaskPriority } from "@open-sunsama/types";
import { usePendingDeletions } from "@/hooks/usePendingDeletions";
import { visibleTasks } from "@/lib/deferred-deletion";
import { getApi } from "@/lib/api";

export interface InfiniteSearchTasksParams {
  query?: string;
  status?: "all" | "active" | "completed";
  priority?: TaskPriority;
  limit?: number;
}

/**
 * Hook for searching tasks with infinite scroll pagination
 * Uses server-side pagination and filtering
 */
export function useInfiniteSearchTasks(params: InfiniteSearchTasksParams) {
  const { query = "", status = "all", priority, limit = 50 } = params;
  const { pending } = usePendingDeletions();
  const select = useCallback(
    (
      data: InfiniteData<
        {
          data: Task[];
          meta: {
            page: number;
            limit: number;
            total: number;
            totalPages: number;
          };
        },
        number
      >
    ) => {
      if (!pending.length) return data;
      const removed = new Set(
        data.pages
          .flatMap((page) => page.data)
          .filter((task) => pending.some((item) => item.taskId === task.id))
          .map((task) => task.id)
      ).size;
      return {
        ...data,
        pages: data.pages.map((page) => ({
          ...page,
          data: visibleTasks(page.data, pending),
          meta: { ...page.meta, total: Math.max(0, page.meta.total - removed) },
        })),
      };
    },
    [pending]
  );

  return useInfiniteQuery({
    select,
    queryKey: [
      "tasks",
      "search",
      "infinite",
      { query, status, priority, limit },
    ],
    queryFn: async ({ pageParam = 1 }) => {
      const api = getApi();

      // Build filter params matching what the API expects
      const filters: Parameters<typeof api.tasks.list>[0] = {
        limit,
        page: pageParam,
        titleSearch: query.trim() || undefined,
      };

      // Status filter
      if (status === "active") {
        filters.completed = false;
      } else if (status === "completed") {
        filters.completed = true;
      }

      // Priority filter
      if (priority) {
        filters.priority = priority;
      }

      const response = await api.tasks.list(filters);

      return { data: response.data ?? [], meta: response.meta };
    },
    initialPageParam: 1,
    getNextPageParam: (lastPage) => {
      const meta = lastPage.meta;
      if (!meta) return undefined;
      if (meta.page < meta.totalPages) {
        return meta.page + 1;
      }
      return undefined;
    },
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });
}
