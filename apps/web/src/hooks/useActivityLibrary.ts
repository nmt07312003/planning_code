/**
 * Reusable activity library ("Thư viện hoạt động").
 *
 * Activities live in the user's preferences (`activityLibrary`). Adding one
 * to a day creates an ordinary task (a copy) on that day, optionally with a
 * time block; the activity itself stays in the library.
 */
import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import type {
  LibraryActivity,
  User,
  UserPreferences,
} from "@open-sunsama/types";
import { useAuth } from "@/hooks/useAuth";
import { getApi } from "@/lib/api";
import { taskKeys, timeBlockKeys } from "@/lib/query-keys";
import { DEFAULT_PREFERENCES } from "@/lib/themes";
import { toast } from "@/hooks/use-toast";
import { createActivityCopies } from "@/lib/activity-scheduling";

export const MAX_ACTIVITIES = 200;
export const DEFAULT_ACTIVITY_MINS = 60;

/** Palette offered when creating an activity (matches the dashboard fills). */
export const ACTIVITY_COLORS = [
  "#6366F1",
  "#14B8A6",
  "#8B5CF6",
  "#F59E0B",
  "#3B82F6",
  "#EC4899",
  "#EF4444",
  "#22C55E",
];

export type ActivityInput = Omit<LibraryActivity, "id">;

function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto)
    return crypto.randomUUID();
  return `act-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/** Drop empty optional fields so the API schema accepts the item. */
function clean(a: LibraryActivity): LibraryActivity {
  const out: LibraryActivity = {
    id: a.id,
    title: a.title.trim().slice(0, 200),
  };
  if (a.estimatedMins && a.estimatedMins >= 5 && a.estimatedMins <= 1440) {
    out.estimatedMins = Math.round(a.estimatedMins);
  }
  if (a.color && /^#[0-9a-fA-F]{6}$/.test(a.color)) out.color = a.color;
  if (a.icon && /^[A-Za-z0-9]{1,40}$/.test(a.icon)) out.icon = a.icon;
  if (a.priority) out.priority = a.priority;
  if (a.notes?.trim()) out.notes = a.notes.trim().slice(0, 2000);
  out.streakEnabled = a.streakEnabled === true;
  return out;
}

export function useActivityLibrary() {
  const { user, updateUser } = useAuth();
  const queryClient = useQueryClient();
  const [isSaving, setIsSaving] = React.useState(false);

  const list = React.useMemo<LibraryActivity[]>(
    () => user?.preferences?.activityLibrary ?? [],
    [user?.preferences?.activityLibrary]
  );

  /** Freshest preferences: the query cache can be newer than this render's user. */
  const currentPreferences = React.useCallback((): UserPreferences => {
    const cached = queryClient.getQueryData<User | null>(["auth", "me"]);
    return {
      ...DEFAULT_PREFERENCES,
      ...(user?.preferences ?? {}),
      ...(cached?.preferences ?? {}),
    };
  }, [queryClient, user?.preferences]);

  const save = React.useCallback(
    async (next: LibraryActivity[]) => {
      setIsSaving(true);
      try {
        await updateUser({
          preferences: {
            ...currentPreferences(),
            activityLibrary: next.map(clean),
          },
        });
      } catch (error) {
        toast({
          variant: "destructive",
          title: "Unable to save the task library",
          description:
            error instanceof Error ? error.message : "Unknown error",
        });
        throw error;
      } finally {
        setIsSaving(false);
      }
    },
    [updateUser, currentPreferences]
  );

  const latest = React.useCallback(
    () => currentPreferences().activityLibrary ?? [],
    [currentPreferences]
  );

  const add = React.useCallback(
    async (input: ActivityInput) => {
      const items = latest();
      if (items.length >= MAX_ACTIVITIES) {
        toast({
          variant: "destructive",
          title: "Library full",
          description: `Up to ${MAX_ACTIVITIES} activities.`,
        });
        return null;
      }
      const activity = clean({ ...input, id: newId() });
      await save([...items, activity]);
      return activity;
    },
    [latest, save]
  );

  const update = React.useCallback(
    async (id: string, patch: Partial<ActivityInput>) => {
      await save(
        latest().map((a) => (a.id === id ? { ...a, ...patch, id } : a))
      );
    },
    [latest, save]
  );

  const remove = React.useCallback(
    async (id: string) => {
      await save(latest().filter((a) => a.id !== id));
    },
    [latest, save]
  );

  /**
   * Create one task per date (yyyy-MM-dd). With `startTime` ("HH:mm"), each
   * task also gets a time block of the activity's estimate (default 60 min).
   */
  const addToDates = React.useCallback(
    async (
      activity: LibraryActivity,
      dates: string[],
      startTime?: string,
      options: { silent?: boolean } = {}
    ) => {
      const result = await createActivityCopies(
        getApi(),
        activity,
        dates,
        startTime
      );
      const { created, failed, unscheduledDates } = result;
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: taskKeys.all }),
        queryClient.invalidateQueries({ queryKey: timeBlockKeys.all }),
      ]);
      if (!options.silent || failed > 0 || unscheduledDates.length > 0) {
        toast({
          ...(failed > 0 && created === 0
            ? { variant: "destructive" as const }
            : {}),
          title:
            created > 0
              ? `Added "${activity.title}" to ${created} ${created === 1 ? "day" : "days"}`
              : `Unable to add "${activity.title}"`,
          description:
            [
              failed > 0
                ? `${failed} days could not be added. Retry the selected dates.`
                : "",
              unscheduledDates.length > 0
                ? `${unscheduledDates.length} tasks saved without a time. Use Auto-schedule in Overview to assign time blocks.`
                : "",
            ]
              .filter(Boolean)
              .join(" ") || undefined,
        });
      }
      return result;
    },
    [queryClient]
  );

  const addActivitiesToDate = React.useCallback(
    async (activities: LibraryActivity[], date: string) => {
      const failedIds: string[] = [];
      let created = 0;
      for (const activity of activities) {
        const result = await createActivityCopies(getApi(), activity, [date]);
        created += result.created;
        if (result.failed) failedIds.push(activity.id);
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: taskKeys.all }),
        queryClient.invalidateQueries({ queryKey: timeBlockKeys.all }),
      ]);
      toast({
        ...(created === 0 ? { variant: "destructive" as const } : {}),
        title: created
          ? `Added ${created} ${created === 1 ? "task" : "tasks"}`
          : "Unable to add tasks",
        description: failedIds.length
          ? `${failedIds.length} tasks could not be added. They’re still selected so you can retry.`
          : "Tasks added. Use Auto-schedule in Overview to find available time slots.",
      });
      return { created, failedIds };
    },
    [queryClient]
  );

  return {
    list,
    add,
    update,
    remove,
    addToDates,
    addActivitiesToDate,
    isSaving,
  };
}
