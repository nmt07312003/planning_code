import * as React from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Separator,
  Skeleton,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui";
import { toast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { DEFAULT_PREFERENCES } from "@/lib/themes";
import {
  useNotificationPreferences,
  useUpdateNotificationPreferences,
} from "@/hooks/useNotificationPreferences";
import type {
  HomeTabPreference,
  RolloverDestination,
  RolloverPosition,
  UserPreferences,
} from "@open-sunsama/types";

/** Rollover destination options */
const ROLLOVER_DESTINATION_OPTIONS = [
  { value: "next_day", label: "Ngày hôm sau" },
  { value: "backlog", label: "Chưa lên lịch" },
] as const;

/** Rollover position options */
const ROLLOVER_POSITION_OPTIONS = [
  { value: "top", label: "Đầu" },
  { value: "bottom", label: "Cuối" },
] as const;

const HOME_TAB_OPTIONS: { value: HomeTabPreference; label: string }[] = [
  { value: "board", label: "Bảng" },
  { value: "tasks", label: "Công việc" },
  { value: "calendar", label: "Lịch" },
];

/**
 * Task settings component for managing task behavior preferences
 */
export function TaskSettings() {
  const { user, updateUser } = useAuth();
  const { data: preferences, isLoading, error } = useNotificationPreferences();
  const updatePreferences = useUpdateNotificationPreferences();
  const [isSavingHomeTab, setIsSavingHomeTab] = React.useState(false);

  const handleRolloverDestinationChange = async (value: string) => {
    try {
      await updatePreferences.mutateAsync({ rolloverDestination: value as RolloverDestination });
      const label = ROLLOVER_DESTINATION_OPTIONS.find((o) => o.value === value)?.label ?? value;
      toast({ title: "Đã cập nhật nơi chuyển việc", description: `Việc chưa xong sẽ chuyển sang: ${label}` });
    } catch {
      // Error toast is handled by the mutation's onError callback
    }
  };

  const handleRolloverPositionChange = async (value: string) => {
    try {
      await updatePreferences.mutateAsync({ rolloverPosition: value as RolloverPosition });
      const label = ROLLOVER_POSITION_OPTIONS.find((o) => o.value === value)?.label ?? value;
      toast({ title: "Đã cập nhật vị trí chuyển việc", description: `Việc được chuyển sẽ nằm ở ${label.toLowerCase()} danh sách` });
    } catch {
      // Error toast is handled by the mutation's onError callback
    }
  };

  const handleHomeTabChange = (value: string) => {
    const nextHomeTab = value as HomeTabPreference;
    const mergedPreferences: UserPreferences = {
      ...DEFAULT_PREFERENCES,
      ...(user?.preferences ?? {}),
      homeTab: nextHomeTab,
    };

    setIsSavingHomeTab(true);
    void updateUser({ preferences: mergedPreferences })
      .then(() => {
        const selectedOption = HOME_TAB_OPTIONS.find(
          (option) => option.value === nextHomeTab
        );
        toast({
          title: "Đã cập nhật trang mặc định",
          description: `Mở /app giờ sẽ vào ${
            selectedOption?.label ?? nextHomeTab
          }.`,
        });
      })
      .finally(() => {
        setIsSavingHomeTab(false);
      });
  };

  if (error) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Công việc</CardTitle>
          <CardDescription>Cấu hình cách xử lý công việc</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="text-center py-4">
            <p className="text-destructive text-[13px]">Không tải được cài đặt công việc</p>
            <p className="text-xs text-muted-foreground mt-1">
              {error instanceof Error ? error.message : "Lỗi không xác định"}
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Trang mặc định</CardTitle>
          <CardDescription>
            Chọn trang mở mặc định khi vào /app
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-medium">Trang chủ mặc định</p>
              <p className="text-xs text-muted-foreground">
                Tùy chọn này được đồng bộ giữa các thiết bị.
              </p>
            </div>
            <Select
              value={user?.preferences?.homeTab ?? "board"}
              onValueChange={handleHomeTabChange}
              disabled={isSavingHomeTab}
            >
              <SelectTrigger className="w-28">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {HOME_TAB_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Chuyển việc chưa xong</CardTitle>
          <CardDescription>
            Chọn cách xử lý việc chưa xong vào cuối mỗi ngày
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-medium">Chuyển sang đâu</p>
                <p className="text-xs text-muted-foreground">
                  Việc chưa xong sẽ đi đâu?
                </p>
              </div>
              {isLoading ? (
                <Skeleton className="h-8 w-28" />
              ) : (
                <Select
                  value={preferences?.rolloverDestination ?? "backlog"}
                  onValueChange={handleRolloverDestinationChange}
                  disabled={updatePreferences.isPending}
                >
                  <SelectTrigger className="w-28">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ROLLOVER_DESTINATION_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
            <Separator />
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-medium">Vị trí</p>
                <p className="text-xs text-muted-foreground">
                  Việc được chuyển nằm ở đâu trong danh sách?
                </p>
              </div>
              {isLoading ? (
                <Skeleton className="h-8 w-28" />
              ) : (
                <Select
                  value={preferences?.rolloverPosition ?? "top"}
                  onValueChange={handleRolloverPositionChange}
                  disabled={updatePreferences.isPending}
                >
                  <SelectTrigger className="w-28">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ROLLOVER_POSITION_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default TaskSettings;
