import * as React from "react";
import { format, parseISO } from "date-fns";
import { enGB } from "date-fns/locale";
import { Link } from "@tanstack/react-router";
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Flame,
  Link2,
  Minus,
  Trophy,
  RotateCcw,
  Trash2,
  Plus,
} from "lucide-react";
import type { LibraryActivity } from "@open-sunsama/types";
import { ActivityIcon } from "@/components/activities/activity-icons";
import { ActivityTaskLinkDialog } from "@/components/activities/activity-task-link-dialog";
import { Sticker } from "@/components/stickers";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  ToastAction,
} from "@/components/ui";
import {
  usePlanningStreak,
  type StreakSummary,
} from "@/hooks/usePlanningStreak";
import type { ActivityDayStatus } from "@/lib/activity-streak";
import { calendarDay, shiftDay } from "@/lib/planning-streak";
import { cn } from "@/lib/utils";
import { useActivityLibrary } from "@/hooks/useActivityLibrary";
import { useStreakGroups } from "@/hooks/useStreakGroups";
import { toast } from "@/hooks/use-toast";
import type { StreakContinuation } from "@/lib/streak-continuation";

const ActivityScheduleDialog = React.lazy(() =>
  import("@/components/activities/activity-schedule-dialog").then((m) => ({
    default: m.ActivityScheduleDialog,
  }))
);
const states: Record<
  ActivityDayStatus,
  { label: string; color: string; icon: typeof Check }
> = {
  restored: {
    label: "Restored in Daily review",
    color: "bg-pastel-sky text-pastel-sky-fg",
    icon: RotateCcw,
  },
  partial: {
    label: "Partially complete · Target not met",
    color: "bg-pastel-violet text-pastel-violet-fg",
    icon: Clock3,
  },
  rest: {
    label: "Scheduled rest day · Streak protected",
    color: "bg-muted/50 text-muted-foreground",
    icon: Minus,
  },
  done: {
    label: "Streak extended",
    color: "bg-pastel-mint text-pastel-mint-fg",
    icon: Check,
  },
  pending: {
    label: "Scheduled · Pending completion",
    color: "bg-pastel-violet text-pastel-violet-fg",
    icon: Clock3,
  },
  missed: {
    label: "Incomplete on this day",
    color: "bg-pastel-peach text-pastel-peach-fg",
    icon: Clock3,
  },
  "other-day": {
    label: "Completed on another day · Not counted",
    color: "bg-pastel-peach text-pastel-peach-fg",
    icon: Clock3,
  },
  empty: {
    label: "Unscheduled",
    color: "bg-muted text-muted-foreground",
    icon: Minus,
  },
  future: {
    label: "Scheduled · Upcoming",
    color: "bg-pastel-sky text-pastel-sky-fg",
    icon: CalendarDays,
  },
};

export function PlanningStreakCard({ compact = false }: { compact?: boolean }) {
  const streak = usePlanningStreak();
  const library = useActivityLibrary();
  const groups = useStreakGroups();
  const [removing, setRemoving] = React.useState<StreakSummary | null>(null);
  const [continuation, setContinuation] = React.useState<
    StreakContinuation | undefined
  >();
  const changing = library.isSaving || groups.saving;
  const continueActivity = (
    activity: LibraryActivity,
    summary: StreakSummary
  ) => {
    setContinuation({
      today: streak.today,
      plannedDays: summary.plannedDays,
      weekdays: summary.group?.weekdays,
    });
    setSchedule(activity);
  };
  const track = async (summary: StreakSummary, enabled: boolean) => {
    if (summary.group) await groups.toggle(summary.group.id, enabled);
    else await library.update(summary.activity.id, { streakEnabled: enabled });
  };
  const [offset, setOffset] = React.useState(0);
  const [detail, setDetail] = React.useState<{
    activityId: string;
    date: string;
  } | null>(null);
  const [schedule, setSchedule] = React.useState<LibraryActivity | null>(null);
  const [linking, setLinking] = React.useState<LibraryActivity | null>(null);
  const [choosing, setChoosing] = React.useState<{
    summary: StreakSummary;
    action: "schedule" | "link" | "continue";
  } | null>(null);
  const week = Array.from({ length: 7 }, (_, i) =>
    shiftDay(streak.today, offset + i - 6)
  );
  const selected = streak.summaries.find(
    (s) => s.activity.id === detail?.activityId
  );
  const dayTasks = detail
    ? streak.tasks.filter(
        (t) =>
          !!t.activityId &&
          !!selected?.activityIds.includes(t.activityId) &&
          t.scheduledDate === detail.date
      )
    : [];
  return (
    <section
      aria-label="Activity streaks"
      className="mt-5 rounded-2xl border border-border/60 bg-card p-4 sm:p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <span className="grid h-8 w-8 place-items-center rounded-xl bg-pastel-peach text-pastel-peach-fg">
              <Flame className="h-5 w-5" />
            </span>
            Streaks
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Track individual activities or group them into a single habit.
          </p>
        </div>
        <Sticker
          name="workhard"
          size={compact ? 48 : 64}
          tilt={-5}
          className="hidden sm:block"
        />
      </div>
      {streak.isPending ? (
        <p role="status" className="mt-4 text-sm text-muted-foreground">
          Checking streak history…
        </p>
      ) : streak.isError ? (
        <p role="alert" className="mt-4 text-sm">
          Unable to load streaks.{" "}
          <button
            className="text-primary underline"
            onClick={() => void streak.retry()}
          >
            Try again
          </button>
        </p>
      ) : !streak.summaries.length ? (
        <div className="mt-4 rounded-xl bg-muted/50 p-4">
          <p className="text-sm font-medium">
            Chọn một điều nhỏ để giữ lửa nhé 🌱
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            Create an English group for reading and listening, or track a single activity from the task library.
          </p>
          <Link
            to="/app/streaks"
            hash="nhom-chuoi"
            className="mt-3 inline-flex min-h-9 items-center rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground"
          >
            Create streak group
          </Link>
        </div>
      ) : (
        <>
          {!compact && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-3">
              <span className="text-xs text-muted-foreground">
                {format(parseISO(week[0]!), "d/M/yyyy")} –{" "}
                {format(parseISO(week[6]!), "d/M/yyyy")}
              </span>
              <div className="flex items-center gap-1">
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Previous 7 days"
                  onClick={() => setOffset((o) => o - 7)}
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setOffset(0)}>
                  Today
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Next 7 days"
                  onClick={() => setOffset((o) => o + 7)}
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
          <div className={cn("mt-4 grid gap-4", !compact && "xl:grid-cols-2")}>
            {(compact ? streak.summaries.slice(0, 3) : streak.summaries).map(
              (s) => {
                const state = states[s.todayStatus];
                return (
                  <article
                    key={s.activity.id}
                    className={cn(
                      "min-w-0",
                      !compact &&
                        "rounded-xl border border-border/60 p-3 sm:p-4"
                    )}
                  >
                    <div className="flex items-center gap-3">
                      <ActivityIcon
                        name={s.activity.icon}
                        color={s.activity.color}
                        size="lg"
                      />
                      <div className="min-w-0 flex-1">
                        <h3 className="break-words text-sm font-semibold">
                          {s.activity.title}
                        </h3>
                        {s.group && (
                          <p className="mt-1 text-[11px] leading-4 text-muted-foreground">
                            Group ·{" "}
                            {streak.activities
                              .filter((activity) =>
                                s.activityIds.includes(activity.id)
                              )
                              .map((activity) => activity.title)
                              .join(", ") || "Previously linked tasks"}
                          </p>
                        )}
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          Today: {state.label}
                        </p>
                        {s.group && s.progressForDay(streak.today).required && (
                          <p className="mt-1 text-xs text-primary">
                            {Math.min(
                              s.progressForDay(streak.today).completed,
                              s.group.dailyTarget
                            )}
                            /{s.group.dailyTarget} completed · Counts once per day
                          </p>
                        )}
                      </div>
                      <span className="shrink-0 text-lg font-semibold tabular-nums">
                        {s.current}
                        <span className="ml-1 text-xs font-normal text-muted-foreground">
                          {s.current === 1 ? "day" : "days"}
                        </span>
                      </span>
                      {!compact && (
                        <button
                          type="button"
                          aria-label={`Remove streak ${s.activity.title}`}
                          title="Stop tracking this streak"
                          disabled={changing}
                          onClick={() => setRemoving(s)}
                          className="rounded-lg p-2 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                    {!compact && (
                      <>
                        <div className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground">
                          <Trophy className="h-3.5 w-3.5" />
                          Best streak · {s.longest} {s.longest === 1 ? "day" : "days"} · Days completed: {s.dates.length}
                        </div>
                        <div
                          aria-label={`Streak calendar for ${s.activity.title}`}
                          className="mt-3 grid grid-cols-7 gap-1"
                        >
                          {week.map((date) => {
                            const status = states[s.statusForDay(date)];
                            const Icon = status.icon;
                            const label = `${format(parseISO(date), "EEEE, d/M/yyyy", { locale: enGB })}: ${status.label}`;
                            return (
                              <button
                                key={date}
                                type="button"
                                aria-label={label}
                                title={label}
                                onClick={() =>
                                  setDetail({ activityId: s.activity.id, date })
                                }
                                className={cn(
                                  "flex min-h-20 min-w-0 flex-col items-center gap-1 rounded-lg py-2 text-xs hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                                  date === streak.today &&
                                    "ring-1 ring-inset ring-primary/40"
                                )}
                              >
                                <span className="text-muted-foreground">
                                  {format(parseISO(date), "EEE", {
                                    locale: enGB,
                                  })}
                                </span>
                                <span
                                  className={cn(
                                    "grid h-7 w-7 place-items-center rounded-full",
                                    status.color
                                  )}
                                >
                                  <Icon
                                    aria-hidden="true"
                                    className="h-4 w-4"
                                  />
                                </span>
                                <span className="tabular-nums">
                                  {format(parseISO(date), "d/M")}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                        <div className="mt-3 flex flex-wrap gap-2 border-t border-border/60 pt-3">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              s.group
                                ? setChoosing({
                                    summary: s,
                                    action: "schedule",
                                  })
                                : setSchedule(s.activity)
                            }
                          >
                            <CalendarDays className="mr-1.5 h-3.5 w-3.5" />
                            Schedule
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              s.group
                                ? setChoosing({
                                    summary: s,
                                    action: "continue",
                                  })
                                : continueActivity(s.activity, s)
                            }
                          >
                            <Plus className="mr-1.5 h-3.5 w-3.5" />
                            Extend schedule
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              s.group
                                ? setChoosing({ summary: s, action: "link" })
                                : setLinking(s.activity)
                            }
                          >
                            <Link2 className="mr-1.5 h-3.5 w-3.5" />
                            Link existing tasks
                          </Button>
                        </div>
                      </>
                    )}
                  </article>
                );
              }
            )}
          </div>
          {!compact && (
            <p className="mt-4 text-xs leading-5 text-muted-foreground">
              Select a day to see which tasks counted. Groups require one completed task by default. You can change the target. Tasks must be scheduled and completed on the same day in{" "}
              {streak.timeZone}. Scheduled rest days preserve your streak. Future days don’t count yet.
            </p>
          )}
        </>
      )}
      <div className="mt-4 flex flex-wrap justify-between gap-3 border-t border-border/60 pt-3 text-sm">
        <Link
          to="/app/streaks"
          className="rounded py-1 font-medium text-primary hover:underline"
        >
          View all streaks
        </Link>
        <Link
          to="/app/streaks"
          hash="nhom-chuoi"
          className="rounded py-1 text-muted-foreground hover:text-primary"
        >
          Manage streak groups
        </Link>
      </div>
      <Dialog
        open={!!removing}
        onOpenChange={(open) => {
          if (!open && !changing) setRemoving(null);
        }}
      >
        <DialogContent className="sm:rounded-2xl">
          <DialogHeader>
            <DialogTitle>
              Stop tracking “{removing?.activity.title}”?
            </DialogTitle>
            <DialogDescription>
              This removes the streak from the list and keeps your tasks, library and history. You can turn tracking back on in Manage streak groups or the task library.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              disabled={changing}
              onClick={() => setRemoving(null)}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={changing}
              onClick={() => {
                if (!removing || changing) return;
                const item = removing;
                void track(item, false)
                  .then(() => {
                    setRemoving(null);
                    toast({
                      title: "Streak tracking turned off",
                      action: (
                        <ToastAction
                          altText="Undo streak removal"
                          onClick={() => {
                            void track(item, true).catch(() => {});
                          }}
                        >
                          Undo
                        </ToastAction>
                      ),
                    });
                  })
                  .catch(() => {});
              }}
            >
              Remove streak
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      <Dialog
        open={!!detail}
        onOpenChange={(open) => {
          if (!open) setDetail(null);
        }}
      >
        <DialogContent className="max-h-[85dvh] overflow-y-auto sm:rounded-2xl">
          <DialogHeader>
            <DialogTitle>
              {selected?.activity.title} ·{" "}
              {detail && format(parseISO(detail.date), "d/M/yyyy")}
            </DialogTitle>
            <DialogDescription>
              {selected && detail
                ? states[selected.statusForDay(detail.date)].label
                : "Day details"}
            </DialogDescription>
          </DialogHeader>
          {selected && detail && (
            <p className="rounded-xl bg-primary/5 p-3 text-xs">
              {selected.progressForDay(detail.date).required
                ? `Completed ${selected.progressForDay(detail.date).completed}/${selected.progressForDay(detail.date).target} tasks required today.`
                : "Scheduled rest day. Only selected days count towards this group’s streak."}
            </p>
          )}
          {selected &&
            detail &&
            detail.date < streak.today &&
            selected.progressForDay(detail.date).required &&
            (selected.progressForDay(detail.date).completed <
              selected.progressForDay(detail.date).target ||
              selected.progressForDay(detail.date).restored) &&
            selected.plannedDays.some((date) => date <= detail.date) && (
              <Link
                to="/app/review"
                search={{
                  date: detail.date,
                  kind: "streak",
                  item: `streak:${selected.group ? `group:${selected.group.id}` : `activity:${selected.activity.id}`}:${detail.date}`,
                }}
                onClick={() => setDetail(null)}
                className="rounded-lg bg-primary/10 px-3 py-2 text-center text-sm font-medium text-primary"
              >
                {selected.progressForDay(detail.date).restored
                  ? "View review and restored days"
                  : "Review and restore streak"}
              </Link>
            )}
          {selected &&
            detail &&
            selected.progressForDay(detail.date).restored && (
              <p className="text-xs text-muted-foreground">
                Streak restored for this day. The completed task count is unchanged.
              </p>
            )}
          {!dayTasks.length ? (
            <p className="py-4 text-sm text-muted-foreground">
              No tasks linked to this activity for this day.
            </p>
          ) : (
            <ul className="space-y-2">
              {dayTasks.map((task) => {
                const completedDay = task.completedAt
                  ? calendarDay(new Date(task.completedAt), streak.timeZone)
                  : null;
                return (
                  <li key={task.id} className="rounded-xl bg-muted/60 p-3">
                    <Link
                      to="/app/focus/$taskId"
                      params={{ taskId: task.id }}
                      className="break-words text-sm font-medium text-primary hover:underline"
                    >
                      {task.title}
                    </Link>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Scheduled ·{" "}
                      {completedDay
                        ? `Completed on ${format(parseISO(completedDay), "d/M/yyyy")}${completedDay === detail?.date && detail.date <= streak.today && selected?.progressForDay(detail.date).required ? " · Counts towards target" : " · Not counted"}`
                        : "Incomplete"}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="text-xs leading-5 text-muted-foreground">
            Open a task to work on it and mark it complete. Tasks completed on another day won’t count towards this day.
          </p>
        </DialogContent>
      </Dialog>
      <Dialog
        open={!!choosing}
        onOpenChange={(open) => {
          if (!open) setChoosing(null);
        }}
      >
        <DialogContent className="max-h-[85dvh] overflow-y-auto sm:rounded-2xl">
          <DialogHeader>
            <DialogTitle>
              Choose an activity for “{choosing?.summary.activity.title}”
            </DialogTitle>
            <DialogDescription>
              These activities share a streak. Select one to{" "}
              {choosing?.action === "continue"
                ? "extend the schedule"
                : choosing?.action === "link"
                  ? "link to existing tasks"
                  : "schedule"}
              .
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            {streak.activities
              .filter((activity) =>
                choosing?.summary.activityIds.includes(activity.id)
              )
              .map((activity) => (
                <button
                  key={activity.id}
                  type="button"
                  onClick={() => {
                    if (choosing?.action === "link") setLinking(activity);
                    else if (choosing?.action === "continue")
                      continueActivity(activity, choosing.summary);
                    else setSchedule(activity);
                    setChoosing(null);
                  }}
                  className="flex min-h-12 w-full items-center gap-3 rounded-xl border p-3 text-left text-sm hover:bg-primary/5"
                >
                  <ActivityIcon name={activity.icon} color={activity.color} />
                  {activity.title}
                </button>
              ))}
          </div>
          {!streak.activities.some((activity) =>
            choosing?.summary.activityIds.includes(activity.id)
          ) && (
            <p className="text-sm text-muted-foreground">
              All activities in this group have been removed from the library. Edit the group to add current activities.
            </p>
          )}
        </DialogContent>
      </Dialog>
      {schedule && (
        <React.Suspense fallback={null}>
          <ActivityScheduleDialog
            activity={schedule}
            continuation={continuation}
            open
            onOpenChange={(open) => {
              if (!open) {
                setSchedule(null);
                setContinuation(undefined);
              }
            }}
          />
        </React.Suspense>
      )}
      {linking && (
        <ActivityTaskLinkDialog
          activity={linking}
          tasks={streak.tasks}
          open
          onOpenChange={(open) => {
            if (!open) setLinking(null);
          }}
        />
      )}
    </section>
  );
}
