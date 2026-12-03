import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type {
  ConnectIntegrationRequest,
  IntegrationAccount,
  IntegrationProviderInfo,
  Task,
  TaskExternalLink,
} from "@open-sunsama/types";
import { isApiError } from "@open-sunsama/api-client";
import { getApiClient } from "@/lib/api";
import { toast } from "@/hooks/use-toast";
import { integrationKeys, taskKeys } from "@/lib/query-keys";

export { integrationKeys };

export interface ImportTaskResult {
  task: Task;
  link: TaskExternalLink;
  alreadyExisted: boolean;
}

/**
 * Turn a provider failure into something a person can act on. "It didn't
 * work" is the same message for a revoked token, a private task and a
 * typo, but only one of those is the user's to fix.
 */
function describeIntegrationError(
  error: unknown,
  fallbackTitle: string
): { title: string; description: string } {
  if (isApiError(error)) {
    switch (error.code) {
      case "PROVIDER_CREDENTIAL_INVALID":
        return { title: "Token bị từ chối", description: error.message };
      case "INVALID_CREDENTIALS":
        return { title: "Kiểm tra lại token", description: error.message };
      case "UNRECOGNIZED_REFERENCE":
        return { title: "Không nhận ra liên kết", description: error.message };
      case "EXTERNAL_TASK_NOT_FOUND":
        return { title: "Không tìm thấy công việc", description: error.message };
      case "PROVIDER_RATE_LIMITED":
        return {
          title: "Bị giới hạn tần suất",
          description: "Dịch vụ đang giới hạn yêu cầu. Thử lại sau giây lát.",
        };
      default:
        return { title: fallbackTitle, description: error.message };
    }
  }
  return {
    title: fallbackTitle,
    description:
      error instanceof Error ? error.message : "Đã xảy ra lỗi.",
  };
}

/** What can be connected, and which fields the connect dialog renders. */
export function useIntegrationProviders() {
  return useQuery({
    queryKey: integrationKeys.providers(),
    queryFn: async (): Promise<IntegrationProviderInfo[]> => {
      const client = getApiClient();
      const response = await client.get<{
        success: boolean;
        data: IntegrationProviderInfo[];
      }>("integrations/providers");
      return response.data;
    },
    // The registry only changes on deploy.
    staleTime: Infinity,
  });
}

export function useIntegrationAccounts() {
  return useQuery({
    queryKey: integrationKeys.accounts(),
    queryFn: async (): Promise<IntegrationAccount[]> => {
      const client = getApiClient();
      const response = await client.get<{
        success: boolean;
        data: IntegrationAccount[];
      }>("integrations/accounts");
      return response.data;
    },
  });
}

export function useConnectIntegration() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (
      body: ConnectIntegrationRequest
    ): Promise<IntegrationAccount> => {
      const client = getApiClient();
      const response = await client.post<{
        success: boolean;
        data: IntegrationAccount;
      }>("integrations/accounts", body);
      return response.data;
    },
    onSuccess: (account) => {
      queryClient.invalidateQueries({ queryKey: integrationKeys.accounts() });
      toast({
        title: `${account.label} connected`,
        description: "Giờ bạn có thể nhập công việc bằng cách dán liên kết.",
      });
    },
    onError: (error) => {
      toast({
        ...describeIntegrationError(error, "Không kết nối được"),
        variant: "destructive",
      });
    },
  });
}

export function useDisconnectIntegration() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (accountId: string): Promise<void> => {
      const client = getApiClient();
      await client.delete(`integrations/accounts/${accountId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: integrationKeys.accounts() });
      queryClient.invalidateQueries({ queryKey: taskKeys.all });
      toast({
        title: "Đã ngắt kết nối",
        description:
          "Công việc đã nhập vẫn được giữ — chỉ là không thể làm mới nữa.",
      });
    },
    onError: (error) => {
      toast({
        ...describeIntegrationError(error, "Không ngắt kết nối được"),
        variant: "destructive",
      });
    },
  });
}

/** Import one task from a pasted link or id. */
export function useImportTask() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (reference: string): Promise<ImportTaskResult> => {
      const client = getApiClient();
      const response = await client.post<{
        success: boolean;
        data: ImportTaskResult;
      }>("integrations/import", { reference });
      return response.data;
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: taskKeys.all });
      toast({
        title: result.alreadyExisted
          ? "Đã nhập trước đó"
          : "Đã nhập công việc",
        description: result.alreadyExisted
          ? `"${result.task.title}" đã có trong mục Chưa lên lịch.`
          : `"${result.task.title}" đã vào mục Chưa lên lịch.`,
      });
    },
    onError: (error) => {
      toast({
        ...describeIntegrationError(error, "Không nhập được"),
        variant: "destructive",
      });
    },
  });
}

/** Pull a linked task's current values from the provider. */
export function useRefreshLinkedTask() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (
      linkId: string
    ): Promise<{ task: Task; link: TaskExternalLink }> => {
      const client = getApiClient();
      const response = await client.post<{
        success: boolean;
        data: { task: Task; link: TaskExternalLink };
      }>(`integrations/links/${linkId}/refresh`);
      return response.data;
    },
    onSuccess: ({ link }) => {
      queryClient.invalidateQueries({ queryKey: taskKeys.all });
      if (link.status === "orphaned") {
        toast({
          title: "Đã bị xóa ở nguồn",
          description:
            "Công việc không còn ở nguồn. Bản trên máy vẫn giữ nguyên.",
        });
      } else {
        toast({ title: "Đã làm mới từ nguồn" });
      }
    },
    onError: (error) => {
      toast({
        ...describeIntegrationError(error, "Không làm mới được"),
        variant: "destructive",
      });
    },
  });
}
