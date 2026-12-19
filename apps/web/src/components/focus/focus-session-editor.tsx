import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Task, WorkSession } from "@open-sunsama/types";
import { getApi, getApiClient } from "@/lib/api";
import { taskKeys, timerKeys, workSessionKeys } from "@/lib/query-keys";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { useTasks } from "@/hooks/useTasks";
import { useTimeBlocksForDate } from "@/hooks/useTimeBlocks";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "@/hooks/use-toast";
import { parseSessionDuration } from "@/lib/focus-session-duration";
import { formatClock } from "@/hooks/useTaskTimerToggle";

export function FocusSessionEditor({
  task,
  open,
  onOpenChange,
}: {
  task: Task;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const qc = useQueryClient();
  const { user } = useAuth();
  const writeTask = (updated: Task) => {
    qc.setQueryData(taskKeys.detail(updated.id), updated);
    qc.setQueriesData<Task[]>({ queryKey: taskKeys.lists() }, (list) =>
      list?.map((t) => (t.id === updated.id ? updated : t))
    );
  };
  const { data: dayTasks = [] } = useTasks({
    scheduledDate: task.scheduledDate ?? undefined,
    limit: 1000,
  });
  const { data: dayBlocks = [] } = useTimeBlocksForDate(
    task.scheduledDate ?? new Date().toISOString().slice(0, 10)
  );
  const [destinations, setDestinations] = React.useState<
    Record<string, string>
  >({});
  const candidates = dayTasks.filter(
    (t) =>
      t.id === task.id ||
      (task.activityId
        ? t.activityId === task.activityId
        : t.title === task.title)
  );
  const slot = (t: Task) => {
    const starts = dayBlocks
      .filter((b) => b.taskId === t.id)
      .map((b) => +new Date(b.startTime));
    return starts.length
      ? new Intl.DateTimeFormat("en-GB", {
          timeZone: user?.timezone || undefined,
          hour: "2-digit",
          minute: "2-digit",
          hourCycle: "h23",
        }).format(new Date(Math.min(...starts)))
      : "No time set";
  };
  const [drafts, setDrafts] = React.useState<Record<string, string>>({});
  const sessions = useQuery({
    queryKey: [...workSessionKeys.all, "task", task.id],
    enabled: open,
    queryFn: async () => {
      const response = await getApiClient().get<{ data: WorkSession[] }>(
        "work-sessions",
        { searchParams: { taskId: task.id } }
      );
      return response.data
        .filter((s) => !s.isRunning)
        .sort((a, b) => +new Date(b.startedAt) - +new Date(a.startedAt));
    },
  });
  React.useEffect(() => {
    if (open) {
      setDrafts({});
      setDestinations({});
    }
  }, [open, task.id]);
  const refresh = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: taskKeys.all }),
      qc.invalidateQueries({ queryKey: timerKeys.active() }),
      qc.invalidateQueries({ queryKey: workSessionKeys.all }),
    ]);
  };
  const pause = useMutation({
    mutationFn: () => getApi().tasks.timerStop(task.id),
    onSuccess: async (updated) => {
      writeTask(updated);
      await refresh();
    },
    onError: (e: Error) =>
      toast({
        variant: "destructive",
        title: "Unable to pause",
        description: e.message,
      }),
  });
  const save = useMutation({
    mutationFn: async ({
      id,
      text,
      taskId,
    }: {
      id: string;
      text: string;
      taskId: string;
    }) => {
      const durationSeconds = parseSessionDuration(text);
      if (durationSeconds === null)
        throw new Error(
          "Enter minutes or hours:minutes:seconds, such as 45 or 1:00:00."
        );
      return getApiClient().patch<{ data: { task: Task; movedTask?: Task } }>(
        "work-sessions/" + id,
        { durationSeconds, taskId }
      );
    },
    onSuccess: async (result, variables) => {
      writeTask(result.data.task);
      if (result.data.movedTask) writeTask(result.data.movedTask);
      setDestinations((previous) => {
        const next = { ...previous };
        delete next[variables.id];
        return next;
      });
      setDrafts((previous) => {
        const next = { ...previous };
        delete next[variables.id];
        return next;
      });
      await refresh();
      toast({ title: "Session updated and totals recalculated" });
    },
    onError: (e: Error) =>
      toast({
        variant: "destructive",
        title: "Unable to edit time",
        description: e.message,
      }),
  });
  const dateTime = (value: Date) =>
    new Intl.DateTimeFormat("en-GB", {
      timeZone:
        user?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone,
      dateStyle: "short",
      timeStyle: "short",
    }).format(new Date(value));
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85dvh] max-w-lg overflow-y-auto">
        <DialogTitle>Edit focus time</DialogTitle>
        <DialogDescription>
          {task.title} · Adjust the duration or move the session to the correct task. Task totals, daily totals and reports will update.
        </DialogDescription>
        {task.timerStartedAt ? (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Pause the active session to save it before editing.
            </p>
            <button
              type="button"
              disabled={pause.isPending}
              onClick={() => pause.mutate()}
              className="rounded-lg bg-primary px-3 py-2 text-sm text-primary-foreground"
            >
              {pause.isPending ? "Saving session…" : "Pause and edit"}
            </button>
          </div>
        ) : sessions.isLoading ? (
          <p role="status">Loading sessions…</p>
        ) : sessions.isError ? (
          <p role="alert">
            Unable to load sessions.{" "}
            <button onClick={() => void sessions.refetch()}>Try again</button>
          </p>
        ) : !sessions.data?.length ? (
          <p className="text-sm text-muted-foreground">
            No saved focus sessions for this task.
          </p>
        ) : (
          <div className="space-y-3">
            {sessions.data.map((session) => {
              const seconds = Math.max(
                0,
                Math.round(
                  (+new Date(session.endedAt) - +new Date(session.startedAt)) /
                    1000
                )
              );
              const value = drafts[session.id] ?? formatClock(seconds);
              return (
                <form
                  key={session.id}
                  onSubmit={(e) => {
                    e.preventDefault();
                    save.mutate({
                      id: session.id,
                      text: value,
                      taskId: destinations[session.id] ?? task.id,
                    });
                  }}
                  className="rounded-lg border border-border p-3"
                >
                  <p className="mb-2 text-xs text-muted-foreground">
                    {dateTime(session.startedAt)} → {dateTime(session.endedAt)}
                  </p>
                  {candidates.length > 1 && (
                    <label className="mb-2 block text-xs">
                      Assign to task
                      <select
                        aria-label={
                          "Assigned task " + dateTime(session.startedAt)
                        }
                        value={destinations[session.id] ?? task.id}
                        onChange={(e) =>
                          setDestinations((previous) => ({
                            ...previous,
                            [session.id]: e.target.value,
                          }))
                        }
                        className="mt-1 w-full rounded-md border border-input bg-background px-2 py-2 text-sm"
                      >
                        {candidates.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.title} · {slot(t)}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  <div className="flex items-end gap-2">
                    <label className="min-w-0 flex-1 text-xs">
                      Actual focus time
                      <input
                        aria-label={
                          "Session duration " + dateTime(session.startedAt)
                        }
                        value={value}
                        onChange={(e) =>
                          setDrafts((d) => ({
                            ...d,
                            [session.id]: e.target.value,
                          }))
                        }
                        className="mt-1 w-full rounded-md border border-input bg-background px-2 py-2 text-sm"
                      />
                    </label>
                    <button
                      type="submit"
                      disabled={
                        save.isPending ||
                        (drafts[session.id] === undefined &&
                          (destinations[session.id] ?? task.id) === task.id)
                      }
                      className="rounded-md bg-primary px-3 py-2 text-sm text-primary-foreground disabled:opacity-50"
                    >
                      Save
                    </button>
                  </div>
                </form>
              );
            })}
            <p className="text-xs text-muted-foreground">
              Enter 45 for 45 minutes, 1:00 or 1:00:00 for an hour, or 0 to clear the duration. The start time stays the same.
            </p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
