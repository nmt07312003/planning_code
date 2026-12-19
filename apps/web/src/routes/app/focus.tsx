import * as React from "react";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { format, parseISO } from "date-fns";
import { enGB } from "date-fns/locale";
import {
  ChevronLeft,
  ChevronRight,
  Timer,
  CheckCircle2,
  Play,
  Clock3,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useTasks, useUpdateTask } from "@/hooks/useTasks";
import { useTimeBlocksForDate } from "@/hooks/useTimeBlocks";
import { useWorkSessions } from "@/hooks/useWorkSessions";
import { FocusTimer } from "@/components/focus";
import { ActivityPicker } from "@/components/activities/activity-picker";
import { Sticker } from "@/components/stickers";
import { calendarDay, shiftDay } from "@/lib/planning-streak";
import {
  focusDayWindow,
  focusDuration,
  sessionSeconds,
} from "@/lib/focus-report";
import { cn } from "@/lib/utils";

export default function DailyFocusPage() {
  const { user } = useAuth();
  const search = useSearch({ from: "/app/focus" });
  const navigate = useNavigate();
  const zone =
    user?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone;
  const [now, setNow] = React.useState(() => new Date());
  React.useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const today = calendarDay(now, zone);
  const date = search.date ?? today;
  const dayWindow = React.useMemo(
    () => focusDayWindow(date, zone),
    [date, zone]
  );
  const {
    data: tasks = [],
    isLoading,
    isError,
  } = useTasks({ scheduledDate: date, limit: 1000 });
  const { data: blocks = [] } = useTimeBlocksForDate(date);
  const sessionsQuery = useWorkSessions(
    dayWindow.start.toISOString(),
    dayWindow.end.toISOString(),
    { respectVisibility: false, merge: false }
  );
  const sessions = (sessionsQuery.data ?? []).filter(
    (s) =>
      sessionSeconds(s, dayWindow.start, dayWindow.end, now) > 0 || s.isRunning
  );
  const update = useUpdateTask();
  const selected = tasks.find((task) => task.id === search.task);
  const ordered = [...tasks].sort((a, b) => {
    const start = (id: string) =>
      blocks
        .filter((block) => block.taskId === id)
        .reduce(
          (n, block) => Math.min(n, new Date(block.startTime).getTime()),
          Infinity
        );
    return (
      Number(!!a.completedAt) - Number(!!b.completedAt) ||
      start(a.id) - start(b.id) ||
      a.position - b.position
    );
  });
  const totalSeconds = sessions.reduce(
    (sum, s) => sum + sessionSeconds(s, dayWindow.start, dayWindow.end, now),
    0
  );
  const planned = tasks.reduce(
    (sum, task) => sum + (task.estimatedMins ?? 0),
    0
  );
  const taskTime = (id: string) =>
    sessions
      .filter((s) => s.taskId === id)
      .reduce(
        (sum, s) =>
          sum + sessionSeconds(s, dayWindow.start, dayWindow.end, now),
        0
      );
  const time = (instant: Date | string) =>
    new Intl.DateTimeFormat("en-GB", {
      timeZone: zone,
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).format(new Date(instant));
  const changeDay = (day: string) =>
    void navigate({ to: "/app/focus", search: { date: day } });

  return (
    <div className="h-full min-w-0 overflow-y-auto">
      <div className="mx-auto w-full max-w-[1280px] p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-xl font-semibold">
              <Timer className="h-5 w-5 text-primary" /> Daily focus
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Choose a task for the selected day, then start the timer.
            </p>
          </div>
          <div className="flex max-w-full flex-wrap items-center gap-1 rounded-xl border border-border bg-card p-1">
            <button
              type="button"
              aria-label="Previous day"
              onClick={() => changeDay(shiftDay(date, -1))}
              className="rounded-lg p-2 hover:bg-accent"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <input
              aria-label="Focus date"
              type="date"
              value={date}
              onChange={(e) => e.target.value && changeDay(e.target.value)}
              className="min-w-0 rounded-lg bg-transparent px-1 py-2 text-sm"
            />
            <button
              type="button"
              aria-label="Next day"
              onClick={() => changeDay(shiftDay(date, 1))}
              className="rounded-lg p-2 hover:bg-accent"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => void navigate({ to: "/app/focus", search: {} })}
              className="rounded-lg px-2 py-2 text-xs hover:bg-accent"
            >
              Today
            </button>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {[
            ["Time focused", focusDuration(totalSeconds)],
            [
              "Planned",
              `${tasks.length} ${tasks.length === 1 ? "task" : "tasks"} · ${focusDuration(planned * 60)}`,
            ],
            [
              "Selected day",
              format(parseISO(date), "EEEE, d/M", { locale: enGB }),
            ],
          ].map(([label, value]) => (
            <div
              key={label}
              className="min-w-0 rounded-xl border border-border/60 bg-card p-3"
            >
              <p className="text-xs text-muted-foreground">{label}</p>
              <p className="mt-1 break-words text-base font-semibold capitalize">
                {value}
              </p>
            </div>
          ))}
        </div>
        <div className="mt-4 grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
          <section
            className="min-w-0 rounded-xl border border-border/60 bg-card p-4"
            aria-label="Tasks for the day"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">
                Tasks · {format(parseISO(date), "d/M")}
              </h2>
              <ActivityPicker date={date}>
                <button
                  type="button"
                  className="rounded-lg bg-primary/10 px-3 py-2 text-xs font-medium text-primary"
                >
                  Add from library
                </button>
              </ActivityPicker>
            </div>
            {isLoading ? (
              <p role="status" className="py-6 text-sm text-muted-foreground">
                Loading tasks…
              </p>
            ) : isError ? (
              <p role="alert" className="py-6 text-sm text-destructive">
                Unable to load tasks. Check your connection and try again.
              </p>
            ) : ordered.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-8 text-center">
                <Sticker name="cat" size={54} />
                <p className="text-sm text-muted-foreground">
                  No tasks for this day. Choose one from the library to get started.
                </p>
              </div>
            ) : (
              <div className="mt-3 space-y-2">
                {ordered.map((task) => {
                  const taskBlocks = blocks
                    .filter((b) => b.taskId === task.id)
                    .sort(
                      (a, b) =>
                        new Date(a.startTime).getTime() -
                        new Date(b.startTime).getTime()
                    );
                  return (
                    <button
                      key={task.id}
                      type="button"
                      aria-pressed={selected?.id === task.id}
                      onClick={() =>
                        void navigate({
                          to: "/app/focus",
                          search: { date, task: task.id },
                        })
                      }
                      className={cn(
                        "flex w-full min-w-0 items-start gap-3 rounded-xl border p-3 text-left transition-colors hover:bg-accent",
                        selected?.id === task.id
                          ? "border-primary bg-primary/5"
                          : "border-border/60"
                      )}
                    >
                      {task.completedAt ? (
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                      ) : (
                        <Play className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                      )}
                      <span className="min-w-0 flex-1">
                        <span
                          className={cn(
                            "block break-words text-sm font-medium",
                            task.completedAt &&
                              "line-through text-muted-foreground"
                          )}
                        >
                          {task.title}
                        </span>
                        <span className="mt-1 block text-xs text-muted-foreground">
                          {taskBlocks.length
                            ? taskBlocks
                                .map(
                                  (b) =>
                                    `${time(b.startTime)}–${time(b.endTime)}`
                                )
                                .join(" · ")
                            : "No time set"}{" "}
                          · Estimated{" "}
                          {task.estimatedMins
                            ? focusDuration(task.estimatedMins * 60)
                            : "not set"}
                        </span>
                        <span className="mt-1 block text-xs text-emerald-600 dark:text-emerald-400">
                          Today’s total: {focusDuration(taskTime(task.id))}
                          {task.timerStartedAt ? " · Running" : ""}
                        </span>
                      </span>
                      <span className="shrink-0 text-xs text-primary">
                        {selected?.id === task.id ? "Selected" : "Select"}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
          <section
            className="min-w-0 lg:sticky lg:top-4"
            aria-label="Focus timer"
          >
            {selected ? (
              <>
                <h2 className="mb-2 break-words text-sm font-semibold">
                  {selected.title}
                </h2>
                {date !== today && (
                  <p className="mb-2 rounded-lg bg-primary/5 p-2 text-xs text-muted-foreground">
                    Starting now will log this session under today (
                    {format(parseISO(today), "d/M")}), based on when you actually work.
                  </p>
                )}
                <FocusTimer
                  key={selected.id}
                  task={selected}
                  onActualMinsChange={(actualMins) =>
                    update.mutate({ id: selected.id, data: { actualMins } })
                  }
                  onPlannedMinsChange={(estimatedMins) =>
                    update.mutate({ id: selected.id, data: { estimatedMins } })
                  }
                />
                <p className="mt-2 text-xs text-muted-foreground">
                  Tasks with the same name are tracked separately. The timer shows time since you last pressed Start. Task and daily totals include any edits to logged sessions.
                </p>
              </>
            ) : (
              <div className="rounded-xl border border-dashed border-primary/30 bg-primary/5 p-6 text-center">
                <Sticker name="workhard" size={64} />
                <p className="mt-3 text-sm font-medium">
                  Choose a task to focus on
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  The timer will appear here alongside your task list.
                </p>
              </div>
            )}
          </section>
        </div>
        <section
          className="mt-4 min-w-0 rounded-xl border border-border/60 bg-card p-4"
          aria-label="Daily focus history"
        >
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <Clock3 className="h-4 w-4 text-primary" /> What did you focus on?
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Focus sessions on{" "}
            {format(parseISO(date), "d/M/yyyy")}. Sessions that cross midnight are split between days.
          </p>
          {sessionsQuery.isError ? (
            <p role="alert" className="mt-4 text-sm text-destructive">
              Unable to load focus history.
            </p>
          ) : sessionsQuery.isLoading ? (
            <p role="status" className="mt-4 text-sm text-muted-foreground">
              Loading history…
            </p>
          ) : sessions.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No focus sessions for this day.
            </p>
          ) : (
            <div className="mt-3 divide-y divide-border/50">
              {[...sessions]
                .sort(
                  (a, b) =>
                    new Date(b.startedAt).getTime() -
                    new Date(a.startedAt).getTime()
                )
                .map((session) => (
                  <div
                    key={session.id}
                    className="flex flex-wrap items-center gap-2 py-3"
                  >
                    <Link
                      to="/app/focus/$taskId"
                      params={{ taskId: session.taskId }}
                      className="min-w-0 flex-1 break-words text-sm font-medium hover:text-primary"
                    >
                      {session.taskTitle}
                    </Link>
                    <span className="text-xs tabular-nums text-muted-foreground">
                      {time(
                        new Date(
                          Math.max(
                            new Date(session.startedAt).getTime(),
                            dayWindow.start.getTime()
                          )
                        )
                      )}
                      –
                      {session.isRunning && date === today
                        ? "running"
                        : time(
                            new Date(
                              Math.min(
                                new Date(session.endedAt).getTime(),
                                dayWindow.end.getTime()
                              )
                            )
                          )}
                    </span>
                    <span className="rounded-lg bg-pastel-mint px-2 py-1 text-xs font-medium text-pastel-mint-fg">
                      {focusDuration(
                        sessionSeconds(
                          session,
                          dayWindow.start,
                          dayWindow.end,
                          now
                        )
                      )}
                    </span>
                  </div>
                ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
