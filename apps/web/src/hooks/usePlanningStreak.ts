import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { getApi } from "@/lib/api";
import { taskKeys } from "@/lib/query-keys";
import {
  calendarDay,
  fetchPlanningHistory,
  planningHistoryFilters,
} from "@/lib/planning-streak";
import { activityStreak } from "@/lib/activity-streak";
import { restoredStreakDates } from "@/lib/review-journal";
import { groupedStreak } from "@/lib/grouped-streak";
import type { LibraryActivity, StreakGroup, Task } from "@open-sunsama/types";
import { usePendingDeletions } from "@/hooks/usePendingDeletions";
import { visibleTasks } from "@/lib/deferred-deletion";

export type StreakSummary = ReturnType<typeof activityStreak> & {
  activity: LibraryActivity;
  activityIds: string[];
  group?: StreakGroup;
};

export function usePlanningStreak() {
  const { user, isAuthenticated } = useAuth();
  const { pending } = usePendingDeletions();
  const select = React.useCallback(
    (tasks: Task[]) => visibleTasks(tasks, pending),
    [pending]
  );
  const timeZone =
    user?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone;
  const [today, setToday] = React.useState(() =>
    calendarDay(new Date(), timeZone)
  );
  React.useEffect(() => {
    const refresh = () => setToday(calendarDay(new Date(), timeZone));
    refresh();
    const interval = window.setInterval(refresh, 30_000);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [timeZone]);

  // Stay under task lists with a plain Task[] so existing optimistic changes,
  // undo/redo and WebSocket invalidations update the streak too.
  const query = useQuery({
    select,
    queryKey: [
      ...taskKeys.list(planningHistoryFilters("9999-12-31")),
      "activity-streaks",
      user?.id,
    ],
    queryFn: ({ signal }) =>
      fetchPlanningHistory(getApi().tasks.list, "9999-12-31", signal),
    enabled: isAuthenticated && !!user,
    staleTime: 30_000,
    refetchOnWindowFocus: true,
    refetchInterval: 60_000,
  });
  const activities = user?.preferences?.activityLibrary ?? [];
  const tracked = activities.filter(
    (activity) => activity.streakEnabled === true
  );
  const groups = user?.preferences?.streakGroups ?? [];
  const summaries = React.useMemo<StreakSummary[]>(
    () => [
      ...groups
        .filter((group) => group.enabled !== false)
        .map((group) => ({
          activity: {
            id: `group:${group.id}`,
            title: group.title,
            icon: group.icon ?? "BookOpen",
            color: group.color ?? "#8B5CF6",
          },
          activityIds: group.activityIds,
          group,
          ...groupedStreak(
            group,
            query.data ?? [],
            today,
            timeZone,
            restoredStreakDates(
              user?.preferences?.reviewJournal,
              `group:${group.id}`
            )
          ),
        })),
      ...tracked.map((activity) => ({
        activity,
        activityIds: [activity.id],
        ...activityStreak(
          activity.id,
          query.data ?? [],
          today,
          timeZone,
          restoredStreakDates(
            user?.preferences?.reviewJournal,
            `activity:${activity.id}`
          )
        ),
      })),
    ],
    [
      user?.preferences?.activityLibrary,
      user?.preferences?.streakGroups,
      user?.preferences?.reviewJournal,
      query.data,
      today,
      timeZone,
    ]
  );
  return {
    summaries,
    activities,
    tasks: query.data ?? [],
    today,
    timeZone,
    isPending: query.isPending,
    isError: query.isError,
    retry: query.refetch,
  };
}
