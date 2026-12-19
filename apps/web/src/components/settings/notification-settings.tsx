import * as React from "react";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Separator,
  Switch,
  Skeleton,
} from "@/components/ui";
import { toast } from "@/hooks/use-toast";
import { TaskReminderDialog, EmailNotificationsDialog } from "@/components/settings";
import {
  useNotificationPreferences,
  useUpdateNotificationPreferences,
  requestNotificationPermission,
  getNotificationPermissionStatus,
} from "@/hooks/useNotificationPreferences";

/** Get task reminders status text */
function getTaskReminderStatus(preferences: { taskRemindersEnabled: boolean; reminderTiming: number } | undefined) {
  if (!preferences) return "";
  if (!preferences.taskRemindersEnabled) return "Off";
  const timing = preferences.reminderTiming;
  if (timing === 60) return "1 hour before";
  if (timing === 120) return "2 hours before";
  return `${timing} min before`;
}

/** Get email status text */
function getEmailStatus(preferences: { emailNotificationsEnabled: boolean; dailySummaryEnabled: boolean } | undefined) {
  if (!preferences) return "";
  if (!preferences.emailNotificationsEnabled) return "Off";
  if (preferences.dailySummaryEnabled) return "Daily digest";
  return "On";
}

/**
 * Notification settings component for managing notification preferences
 */
export function NotificationSettings() {
  const { data: preferences, isLoading, error } = useNotificationPreferences();
  const updatePreferences = useUpdateNotificationPreferences();
  const [taskReminderDialogOpen, setTaskReminderDialogOpen] = React.useState(false);
  const [emailDialogOpen, setEmailDialogOpen] = React.useState(false);
  const [pushLoading, setPushLoading] = React.useState(false);
  const permissionStatus = React.useMemo(() => getNotificationPermissionStatus(), []);

  const handleTaskReminderSave = async (taskRemindersEnabled: boolean, reminderTiming: number) => {
    await updatePreferences.mutateAsync({ taskRemindersEnabled, reminderTiming });
    toast({ title: "Task reminders updated", description: "Reminder preferences saved." });
  };

  const handleEmailSave = async (emailNotificationsEnabled: boolean, dailySummaryEnabled: boolean) => {
    await updatePreferences.mutateAsync({ emailNotificationsEnabled, dailySummaryEnabled });
    toast({ title: "Email notifications updated", description: "Email notification preferences saved." });
  };

  const handlePushToggle = async () => {
    if (!permissionStatus.supported) {
      toast({ variant: "destructive", title: "Unsupported", description: "This browser doesn’t support notifications." });
      return;
    }
    const currentEnabled = preferences?.pushNotificationsEnabled ?? false;
    setPushLoading(true);
    try {
      if (!currentEnabled) {
        const permission = await requestNotificationPermission();
        if (permission === "granted") {
          await updatePreferences.mutateAsync({ pushNotificationsEnabled: true });
          toast({ title: "Browser notifications enabled", description: "You’ll receive notifications in this browser." });
        } else if (permission === "denied") {
          toast({ variant: "destructive", title: "Permission denied", description: "Enable notifications in your browser settings." });
        }
      } else {
        await updatePreferences.mutateAsync({ pushNotificationsEnabled: false });
        toast({ title: "Browser notifications disabled", description: "You’ll no longer receive notifications in this browser." });
      }
    } finally {
      setPushLoading(false);
    }
  };

  if (error) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Notifications</CardTitle>
          <CardDescription>Choose how to receive notifications</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="text-center py-4">
            <p className="text-destructive text-[13px]">Unable to load notification settings</p>
            <p className="text-xs text-muted-foreground mt-1">
              {error instanceof Error ? error.message : "Unknown error"}
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Notifications</CardTitle>
          <CardDescription>Choose how to receive notifications</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {/* Task Reminders */}
            <div className="flex items-center justify-between gap-4">
              <div className="flex-1 min-w-0">
                <p className="text-[13px] font-medium">Task reminders</p>
                <p className="text-xs text-muted-foreground">Get a reminder before a scheduled task starts</p>
                {isLoading ? (
                  <Skeleton className="h-3 w-20 mt-1" />
                ) : (
                  <p className="text-[10px] text-muted-foreground mt-0.5">Status: {getTaskReminderStatus(preferences)}</p>
                )}
              </div>
              <Button variant="outline" size="sm" onClick={() => setTaskReminderDialogOpen(true)} disabled={isLoading}>
                Configure
              </Button>
            </div>
            <Separator />
            {/* Email Notifications */}
            <div className="flex items-center justify-between gap-4">
              <div className="flex-1 min-w-0">
                <p className="text-[13px] font-medium">Email notifications</p>
                <p className="text-xs text-muted-foreground">Receive a daily email digest</p>
                {isLoading ? (
                  <Skeleton className="h-3 w-16 mt-1" />
                ) : (
                  <p className="text-[10px] text-muted-foreground mt-0.5">Status: {getEmailStatus(preferences)}</p>
                )}
              </div>
              <Button variant="outline" size="sm" onClick={() => setEmailDialogOpen(true)} disabled={isLoading}>
                Configure
              </Button>
            </div>
            <Separator />
            {/* Browser Notifications */}
            <div className="flex items-center justify-between gap-4">
              <div className="flex-1 min-w-0">
                <p className="text-[13px] font-medium">Browser notifications</p>
                <p className="text-xs text-muted-foreground">Get notifications in this browser</p>
                {!permissionStatus.supported && (
                  <p className="text-[10px] text-yellow-600 dark:text-yellow-500 mt-0.5">Your browser doesn’t support notifications</p>
                )}
                {permissionStatus.supported && permissionStatus.permission === "denied" && (
                  <p className="text-[10px] text-yellow-600 dark:text-yellow-500 mt-0.5">Notifications are blocked in your browser settings</p>
                )}
              </div>
              {isLoading ? (
                <Skeleton className="h-5 w-9" />
              ) : (
                <Switch
                  checked={preferences?.pushNotificationsEnabled ?? false}
                  onCheckedChange={handlePushToggle}
                  disabled={pushLoading || !permissionStatus.supported || permissionStatus.permission === "denied"}
                />
              )}
            </div>
          </div>
        </CardContent>
      </Card>
      <TaskReminderDialog
        open={taskReminderDialogOpen}
        onOpenChange={setTaskReminderDialogOpen}
        taskRemindersEnabled={preferences?.taskRemindersEnabled ?? true}
        reminderTiming={preferences?.reminderTiming ?? 15}
        onSave={handleTaskReminderSave}
        isLoading={isLoading}
      />
      <EmailNotificationsDialog
        open={emailDialogOpen}
        onOpenChange={setEmailDialogOpen}
        emailNotificationsEnabled={preferences?.emailNotificationsEnabled ?? false}
        dailySummaryEnabled={preferences?.dailySummaryEnabled ?? false}
        onSave={handleEmailSave}
        isLoading={isLoading}
      />
    </>
  );
}

export default NotificationSettings;
