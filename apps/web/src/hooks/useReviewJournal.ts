import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { Idea, ReviewJournal, User } from "@open-sunsama/types";
import { useAuth } from "./useAuth";
import { usePlanningStreak } from "./usePlanningStreak";
import { getApi } from "@/lib/api";
import { ideaKeys } from "@/lib/query-keys";
import { DEFAULT_PREFERENCES } from "@/lib/themes";
import { emptyReviewJournal, reviewCandidates } from "@/lib/review-journal";
import { toast } from "./use-toast";
import { shiftDay } from "@/lib/planning-streak";

const queues = new Map<string, Promise<unknown>>();
export function useReviewJournal() {
  const { user, updateUser } = useAuth();
  const client = useQueryClient();
  const [pending, setPending] = React.useState(0);
  const journal = user?.preferences?.reviewJournal ?? emptyReviewJournal();
  const save = React.useCallback(
    (transform: (current: ReviewJournal) => ReviewJournal): Promise<void> => {
      if (!user) return Promise.reject(new Error("Signed out"));
      setPending((n) => n + 1);
      const previous = queues.get(user.id) ?? Promise.resolve();
      const run = previous
        .catch(() => {})
        .then(async () => {
          const latest = client.getQueryData<User>(["auth", "me"]);
          if (!latest || latest.id !== user.id)
            throw new Error("Your session has changed. Reload the page.");
          const next = transform(
            latest.preferences?.reviewJournal ?? emptyReviewJournal()
          );
          if (next.entries.length > 1000)
            throw new Error("Your journal has reached 1,000 entries. Existing reviews are safe.");
          await updateUser({
            preferences: {
              ...DEFAULT_PREFERENCES,
              ...latest.preferences,
              reviewJournal: next,
            },
          });
          if (
            !client.getQueryData<User>(["auth", "me"])?.preferences
              ?.reviewJournal
          )
            throw new Error("Update the API to save daily reviews.");
        })
        .catch((error) => {
          toast({
            variant: "destructive",
            title: "Unable to save review",
            description:
              error instanceof Error ? error.message : "Please try again.",
          });
          throw error;
        })
        .finally(() => setPending((n) => n - 1));
      queues.set(user.id, run);
      void run
        .finally(() => {
          if (queues.get(user.id) === run) queues.delete(user.id);
        })
        .catch(() => {});
      return run;
    },
    [user?.id, client, updateUser]
  );
  return { journal, save, isSaving: pending > 0 };
}

export function useReviewSources(date?: string) {
  const streak = usePlanningStreak();
  const { user, isAuthenticated } = useAuth();
  const ideas = useQuery({
    queryKey: [...ideaKeys.lists(), "review-all"],
    queryFn: async (): Promise<Idea[]> => getApi().ideas.list({}),
    enabled: isAuthenticated,
  });
  const from = date ?? shiftDay(streak.today, -30);
  const to = date ?? shiftDay(streak.today, -1);
  const candidates = React.useMemo(
    () =>
      reviewCandidates({
        tasks: streak.tasks,
        ideas: ideas.data ?? [],
        preferences: user?.preferences,
        today: streak.today,
        zone: streak.timeZone,
        from,
        to,
        capturedAt: new Date().toISOString(),
      }),
    [
      streak.tasks,
      ideas.data,
      user?.preferences,
      streak.today,
      streak.timeZone,
      from,
      to,
    ]
  );
  return {
    ...streak,
    ideas: ideas.data ?? [],
    candidates,
    from,
    to,
    isPending: streak.isPending || ideas.isPending,
    isError: streak.isError || ideas.isError,
    retry: () => Promise.all([streak.retry(), ideas.refetch()]),
  };
}
