import * as React from "react";
import { Download, Loader2, Plug, Plus } from "lucide-react";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui";
import type { IntegrationProviderInfo } from "@open-sunsama/types";
import {
  useDisconnectIntegration,
  useIntegrationAccounts,
  useIntegrationProviders,
} from "@/hooks/useIntegrations";
import { ImportTaskDialog } from "@/components/kanban/import-task-dialog";
import { ConnectIntegrationDialog } from "./connect-integration-dialog";
import { IntegrationAccountCard } from "./integration-account-card";
import { getIntegrationProviderConfig } from "./integration-provider-icons";

export function IntegrationsSettings() {
  const { data: providers = [] } = useIntegrationProviders();
  const { data: accounts = [], isLoading } = useIntegrationAccounts();
  const disconnectMutation = useDisconnectIntegration();

  const [connectProvider, setConnectProvider] =
    React.useState<IntegrationProviderInfo | null>(null);
  const [isImportOpen, setIsImportOpen] = React.useState(false);

  const handleDisconnect = (accountId: string, label: string) => {
    // Disconnecting keeps every imported task, so a plain confirm is
    // proportionate — nothing here is destructive.
    if (
      !window.confirm(
        `Ngắt kết nối ${label}? Công việc đã nhập vẫn được giữ, chỉ là không thể làm mới nữa.`
      )
    ) {
      return;
    }
    disconnectMutation.mutate(accountId);
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Plug className="h-5 w-5" />
            Nguồn công việc
          </CardTitle>
          <CardDescription>
            Kết nối một công cụ, rồi nhập từng công việc bằng cách dán liên kết: nhấn <span className="font-medium">⌘K</span> và chọn{" "}
            <span className="font-medium">Nhập công việc từ liên kết</span>, hoặc dùng nút bên dưới. Không tự đồng bộ và không ghi ngược lại.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {isLoading ? (
            <div className="flex justify-center py-6">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          ) : accounts.length > 0 ? (
            <div className="space-y-3">
              {accounts.map((account) => (
                <IntegrationAccountCard
                  key={account.id}
                  account={account}
                  onDisconnect={() =>
                    handleDisconnect(account.id, account.label)
                  }
                />
              ))}
            </div>
          ) : (
            <p className="py-2 text-sm text-muted-foreground">
              {providers.length ? "Chưa kết nối nguồn công việc nào." : "Chưa có nguồn công việc nào."}
            </p>
          )}

          <div className="flex flex-wrap gap-2 border-t pt-4">
            {accounts.length > 0 && (
              <Button onClick={() => setIsImportOpen(true)}>
                <Download className="mr-2 h-4 w-4" />
                Nhập công việc
              </Button>
            )}
            {providers.map((provider) => {
              const config = getIntegrationProviderConfig(provider.id);
              const Icon = config.icon;
              return (
                <Button
                  key={provider.id}
                  variant="outline"
                  onClick={() => setConnectProvider(provider)}
                >
                  <Icon className="mr-2 h-4 w-4" />
                  <Plus className="mr-1 h-3 w-3" />
                  {provider.displayName}
                </Button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <ImportTaskDialog open={isImportOpen} onOpenChange={setIsImportOpen} />

      <ConnectIntegrationDialog
        provider={connectProvider}
        open={connectProvider !== null}
        onOpenChange={(open) => {
          if (!open) setConnectProvider(null);
        }}
      />
    </div>
  );
}
