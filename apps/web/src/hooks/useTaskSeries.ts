import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type {
  TaskSeriesWithMeta,
  CreateTaskSeriesInput,
  UpdateTaskSeriesInput,
  TaskSeriesFilterInput,
  CreateTaskSeriesResponse,
  Task,
} from "@open-sunsama/types";
import { getApiClient as getClient } from "@/lib/api";
import { toast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { taskKeys } from "./useTasks";

/**
 * API response types
 */
interface ApiResponse<T> {
  success: boolean;
  data: T;
}

interface PaginatedResponse<T> {
  success: boolean;
  data: T;
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

/**
 * Query key factory for task series
 */
export const taskSeriesKeys = {
  all: ["taskSeries"] as const,
  lists: () => [...taskSeriesKeys.all, "list"] as const,
  list: (filters: TaskSeriesFilterInput) =>
    [...taskSeriesKeys.lists(), filters] as const,
  details: () => [...taskSeriesKeys.all, "detail"] as const,
  detail: (id: string) => [...taskSeriesKeys.details(), id] as const,
  instances: (id: string) =>
    [...taskSeriesKeys.detail(id), "instances"] as const,
};

/**
 * Helper to get typed API methods
 */
function createApiClient() {
  const client = getClient();
  return {
    get: <T>(path: string) => client.get<T>(path),
    post: <T>(path: string, body?: unknown) => client.post<T>(path, body),
    patch: <T>(path: string, body?: unknown) => client.patch<T>(path, body),
    delete: <T>(path: string) => client.delete<T>(path),
  };
}

/**
 * Fetch all task series (routines)
 */
export function useTaskSeriesList(filters?: TaskSeriesFilterInput) {
  const { isAuthenticated } = useAuth();

  return useQuery({
    queryKey: taskSeriesKeys.list(filters ?? {}),
    queryFn: async () => {
      const client = createApiClient();
      const searchParams = new URLSearchParams();
      if (filters?.isActive !== undefined)
        searchParams.set("isActive", String(filters.isActive));
      if (filters?.recurrenceType)
        searchParams.set("recurrenceType", filters.recurrenceType);
      if (filters?.titleSearch)
        searchParams.set("titleSearch", filters.titleSearch);
      if (filters?.page) searchParams.set("page", String(filters.page));
      if (filters?.limit) searchParams.set("limit", String(filters.limit));

      const queryStr = searchParams.toString();
      const path = queryStr ? `task-series?${queryStr}` : "task-series";
      const response =
        await client.get<PaginatedResponse<TaskSeriesWithMeta[]>>(path);
      return response.data;
    },
    enabled: isAuthenticated,
  });
}

/**
 * Fetch a single task series by ID
 */
export function useTaskSeries(id: string | null) {
  const { isAuthenticated } = useAuth();

  return useQuery({
    queryKey: taskSeriesKeys.detail(id ?? ""),
    queryFn: async () => {
      if (!id) throw new Error("No series ID provided");
      const client = createApiClient();
      const response = await client.get<ApiResponse<TaskSeriesWithMeta>>(
        `task-series/${id}`
      );
      return response.data;
    },
    enabled: !!id && isAuthenticated,
  });
}

/**
 * Create a new task series (recurring task)
 */
export function useCreateTaskSeries() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (
      data: CreateTaskSeriesInput
    ): Promise<CreateTaskSeriesResponse> => {
      const client = createApiClient();
      const response = await client.post<ApiResponse<CreateTaskSeriesResponse>>(
        "task-series",
        data
      );
      return response.data;
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: taskSeriesKeys.lists() });
      queryClient.invalidateQueries({ queryKey: taskKeys.lists() });
      // The kanban range prefetch lives outside lists(); refresh it too.
      queryClient.invalidateQueries({ queryKey: taskKeys.rangeAll() });

      toast({
        title: "Đã tạo công việc lặp lại",
        description: `"${result.series.title}" sẽ được lặp lại`,
      });
    },
    onError: (error) => {
      toast({
        variant: "destructive",
        title: "Tạo công việc lặp lại thất bại",
        description: error instanceof Error ? error.message : "Lỗi không xác định",
      });
    },
  });
}

/**
 * Update an existing task series
 */
export function useUpdateTaskSeries() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      id,
      input,
    }: {
      id: string;
      input: UpdateTaskSeriesInput;
    }) => {
      const client = createApiClient();
      const response = await client.patch<ApiResponse<TaskSeriesWithMeta>>(
        `task-series/${id}`,
        input
      );
      return response.data;
    },
    onSuccess: (data, { id }) => {
      queryClient.setQueryData(taskSeriesKeys.detail(id), data);
      queryClient.invalidateQueries({ queryKey: taskSeriesKeys.lists() });

      toast({
        title: "Đã cập nhật công việc lặp lại",
        description: "Đã cập nhật cài đặt lặp lại.",
      });
    },
    onError: (error) => {
      toast({
        variant: "destructive",
        title: "Cập nhật công việc lặp lại thất bại",
        description: error instanceof Error ? error.message : "Lỗi không xác định",
      });
    },
  });
}

/**
 * Stop a task series (stop repeating)
 */
export function useStopTaskSeries() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const client = createApiClient();
      await client.post(`task-series/${id}/stop`);
    },
    onSuccess: (_, id) => {
      queryClient.invalidateQueries({ queryKey: taskSeriesKeys.detail(id) });
      queryClient.invalidateQueries({ queryKey: taskSeriesKeys.lists() });
      queryClient.invalidateQueries({ queryKey: taskKeys.lists() });
      // The kanban range prefetch lives outside lists(); refresh it too.
      queryClient.invalidateQueries({ queryKey: taskKeys.rangeAll() });

      toast({
        title: "Đã ngừng lặp lại",
        description: "Công việc này sẽ không lặp lại nữa.",
      });
    },
    onError: (error) => {
      toast({
        variant: "destructive",
        title: "Ngừng lặp lại thất bại",
        description: error instanceof Error ? error.message : "Lỗi không xác định",
      });
    },
  });
}

/**
 * Delete all incomplete instances and stop the series
 */
export function useDeleteTaskSeriesInstances() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const client = createApiClient();
      const response = await client.post<ApiResponse<{ deletedCount: number }>>(
        `task-series/${id}/delete-instances`
      );
      return response.data;
    },
    onSuccess: (data, id) => {
      queryClient.invalidateQueries({ queryKey: taskSeriesKeys.detail(id) });
      queryClient.invalidateQueries({ queryKey: taskSeriesKeys.lists() });
      queryClient.invalidateQueries({ queryKey: taskKeys.lists() });
      // The kanban range prefetch lives outside lists(); refresh it too.
      queryClient.invalidateQueries({ queryKey: taskKeys.rangeAll() });

      toast({
        title: "Đã ngừng và xóa",
        description: `Đã xóa ${data.deletedCount} lần chưa xong.`,
      });
    },
    onError: (error) => {
      toast({
        variant: "destructive",
        title: "Xóa các lần lặp thất bại",
        description: error instanceof Error ? error.message : "Lỗi không xác định",
      });
    },
  });
}

/**
 * Update all incomplete instances to match the series template
 */
export function useSyncTaskSeriesInstances() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const client = createApiClient();
      const response = await client.post<ApiResponse<{ updatedCount: number }>>(
        `task-series/${id}/sync-instances`
      );
      return response.data;
    },
    onSuccess: (data, id) => {
      queryClient.invalidateQueries({ queryKey: taskSeriesKeys.instances(id) });
      queryClient.invalidateQueries({ queryKey: taskKeys.lists() });
      // The kanban range prefetch lives outside lists(); refresh it too.
      queryClient.invalidateQueries({ queryKey: taskKeys.rangeAll() });

      toast({
        title: "Đã cập nhật các lần lặp",
        description: `Đã cập nhật ${data.updatedCount} lần chưa xong.`,
      });
    },
    onError: (error) => {
      toast({
        variant: "destructive",
        title: "Đồng bộ các lần lặp thất bại",
        description: error instanceof Error ? error.message : "Lỗi không xác định",
      });
    },
  });
}

/**
 * Fetch task instances for a series
 */
export function useTaskSeriesInstances(
  id: string | null,
  filters?: { page?: number; limit?: number; completed?: boolean }
) {
  const { isAuthenticated } = useAuth();

  return useQuery({
    queryKey: [...taskSeriesKeys.instances(id ?? ""), filters ?? {}],
    queryFn: async () => {
      if (!id) throw new Error("No series ID provided");
      const client = createApiClient();

      const searchParams = new URLSearchParams();
      if (filters?.page) searchParams.set("page", String(filters.page));
      if (filters?.limit) searchParams.set("limit", String(filters.limit));
      if (filters?.completed !== undefined)
        searchParams.set("completed", String(filters.completed));

      const queryStr = searchParams.toString();
      const path = queryStr
        ? `task-series/${id}/instances?${queryStr}`
        : `task-series/${id}/instances`;
      const response = await client.get<PaginatedResponse<Task[]>>(path);
      return response.data;
    },
    enabled: !!id && isAuthenticated,
  });
}
