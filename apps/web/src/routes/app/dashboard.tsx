import * as React from "react";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import type {
  LibraryActivity,
  Task,
  TaskPriority,
  TimeBlock,
} from "@open-sunsama/types";
import {
  addDays,
  addMinutes,
  addWeeks,
  differenceInMinutes,
  endOfDay,
  format,
  isSameDay,
  startOfWeek,
} from "date-fns";
import { vi } from "date-fns/locale";
import {
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Flame,
  Plus,
  TrendingUp,
  Trash2,
  Wand2,
} from "lucide-react";
import { useMoveTask, useTasks } from "@/hooks/useTasks";
import { useScheduleDeletion } from "@/hooks/useScheduleDeletion";
import { useViewScroll } from "@/hooks/useViewScroll";
import {
  useCreateTimeBlock,
  useUpdateTimeBlock,
} from "@/hooks/useTimeBlockMutations";
import { PLANNER_COLORS, plannerColor } from "@/lib/planner-colors";
import { ParallelBlocks } from "@/components/dashboard/parallel-blocks";
import { TaskTray } from "@/components/dashboard/task-tray";
import { UnscheduledWeekRow } from "@/components/dashboard/unscheduled-week-row";
import { PlanningStreakCard } from "@/components/dashboard/planning-streak-card";
import {
  SNAP_MINS,
  getSchedulePayload,
  setSchedulePayload,
} from "@/components/dashboard/schedule-dnd";
import {
  formatHours,
  loadTone,
  packOverlaps,
  dayColumnWidth,
  fitWithinDay,
  dayClock,
} from "@/components/dashboard/week-layout";
import { TaskModal } from "@/components/kanban/task-modal.lazy";
import { useTimeBlocksForDateRange } from "@/hooks/useTimeBlocks";
import { useAuth } from "@/hooks/useAuth";
import { useActivityLibrary } from "@/hooks/useActivityLibrary";
import { useScheduleActions, useWorkHours } from "@/hooks/useScheduleActions";
import { ActivityPicker } from "@/components/activities/activity-picker";
import { ActivityIcon } from "@/components/activities/activity-icons";
import { Sticker, stickerForDate } from "@/components/stickers";
import {
  Popover,
  PopoverAnchor,
  PopoverContent,
} from "@/components/ui/popover";
import {
  AddTaskModal,
  prefetchAddTaskModal,
} from "@/components/kanban/add-task-modal.lazy";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
} from "@/components/ui/dialog";
import { getApi } from "@/lib/api";
import { taskKeys, timeBlockKeys } from "@/lib/query-keys";
import { cn } from "@/lib/utils";

const PRIORITY_COLORS: Record<TaskPriority, string> = {
  P0: "#F87171",
  P1: "#FBBF24",
  P2: "#818CF8",
  P3: "#94A3B8",
};
const HOUR_HEIGHT = 52;
const MIN_BLOCK_MINS = 15;
const DURATION_CHIPS = [15, 30, 45, 60, 90, 120];

/** The API gives every new block this blue; treat it as "no color chosen". */
const SERVER_DEFAULT_COLOR = "#3B82F6";

/**
 * A block's own color, else its task's priority color (urgent/high/low),
 * else a stable pastel per title so normal-priority blocks stay varied.
 */
function blockColor(b: TimeBlock, task: Task | undefined): string {
  if (b.color && b.color.toUpperCase() !== SERVER_DEFAULT_COLOR) return b.color;
  if (task && task.priority !== "P2") return PRIORITY_COLORS[task.priority];
  return plannerColor(b.title);
}

/** Pastel fill from a block color; text stays the theme foreground. */
function blockFill(color: string): React.CSSProperties {
  return {
    backgroundColor: `color-mix(in srgb, ${color} 30%, hsl(var(--card)))`,
    borderColor: `color-mix(in srgb, ${color} 45%, transparent)`,
    borderLeft: `3px solid ${color}`,
  };
}

function weekRange(offset: number) {
  const start = addWeeks(startOfWeek(new Date(), { weekStartsOn: 1 }), offset);
  return { start, end: endOfDay(addDays(start, 6)) };
}

function weekTaskFilters(start: Date) {
  return {
    scheduledDateFrom: format(start, "yyyy-MM-dd"),
    scheduledDateTo: format(addDays(start, 6), "yyyy-MM-dd"),
    limit: 500,
  };
}

function isTypingTarget(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  return el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName);
}

const TONES = {
  violet: {
    badge: "bg-pastel-violet text-pastel-violet-fg",
    tint: "from-pastel-violet/50",
  },
  mint: {
    badge: "bg-pastel-mint text-pastel-mint-fg",
    tint: "from-pastel-mint/50",
  },
  peach: {
    badge: "bg-pastel-peach text-pastel-peach-fg",
    tint: "from-pastel-peach/50",
  },
} as const;

function StatCard({
  label,
  shortLabel,
  value,
  hint,
  icon: Icon,
  tone,
}: {
  label: string;
  shortLabel: string;
  value: string;
  hint?: string;
  icon: React.ElementType;
  tone: keyof typeof TONES;
}) {
  const t = TONES[tone];
  return (
    <div
      className="overview-stat-card rounded-xl border border-border/60 bg-card"
      title={`${label}: ${value}${hint ? ` · ${hint}` : ""}`}
    >
      <span
        className={cn(
          "overview-stat-icon flex h-7 w-7 shrink-0 items-center justify-center rounded-lg",
          t.badge
        )}
      >
        <Icon className="h-4 w-4" strokeWidth={2.2} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="overview-stat-main">
          <div className="text-xs text-muted-foreground">
            <span className="overview-stat-label">{label}</span>
            <span className="overview-stat-short-label">{shortLabel}</span>
          </div>
          <div className="text-base font-semibold leading-tight tracking-tight tabular-nums">
            {value}
          </div>
        </div>
        {hint && (
          <div className="overview-stat-hint text-[11px] leading-4 text-muted-foreground">
            {hint}
          </div>
        )}
      </div>
    </div>
  );
}

/** Popover for creating a task + time block at a clicked slot. */
function QuickCreate({
  at,
  onClose,
}: {
  at: { day: Date; startMin: number; top: number } | null;
  onClose: () => void;
}) {
  const { createTaskAt } = useScheduleActions();
  const { list: activities } = useActivityLibrary();
  const [title, setTitle] = React.useState("");
  const [mins, setMins] = React.useState(60);
  const [activity, setActivity] = React.useState<LibraryActivity | null>(null);
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    setTitle("");
    setMins(60);
    setActivity(null);
  }, [at?.day, at?.startMin]);

  if (!at) return null;
  const start = addMinutes(at.day, at.startMin);
  const remaining = 1440 - at.startMin;
  const duration = Math.min(mins, remaining);

  const submit = async () => {
    const t = title.trim();
    if (!t || busy) return;
    setBusy(true);
    await createTaskAt({
      title: t,
      start,
      mins: duration,
      ...(activity ? { activityId: activity.id } : {}),
      ...(activity?.color ? { color: activity.color } : {}),
      ...(activity?.priority ? { priority: activity.priority } : {}),
      ...(activity?.notes ? { notes: activity.notes } : {}),
    });
    setBusy(false);
    onClose();
  };

  return (
    <Popover open onOpenChange={(open) => !open && onClose()}>
      <PopoverAnchor asChild>
        <div
          className="pointer-events-none absolute inset-x-0 h-0"
          style={{ top: at.top }}
        />
      </PopoverAnchor>
      <PopoverContent side="right" align="start" className="w-72 space-y-3 p-3">
        <div className="text-[12px] text-muted-foreground">
          {format(start, "EEEE, d/M", { locale: vi })} ·{" "}
          <span className="font-medium text-foreground">
            {dayClock(start, at.day)}–
            {dayClock(addMinutes(start, duration), at.day)}
          </span>
        </div>
        <input
          autoFocus
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
            setActivity(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void submit();
            }
          }}
          placeholder="Tên công việc…"
          className="h-9 w-full rounded-lg border border-border bg-background/60 px-3 text-[13px] outline-none focus:border-primary"
        />
        <div className="flex flex-wrap gap-1">
          {DURATION_CHIPS.map((m) => (
            <button
              key={m}
              type="button"
              disabled={m > remaining}
              onClick={() => setMins(m)}
              className={cn(
                "rounded-full border px-2.5 py-0.5 text-[12px] transition-colors disabled:cursor-not-allowed disabled:opacity-30",
                duration === m
                  ? "border-primary bg-primary/15 text-primary"
                  : "border-border text-muted-foreground hover:text-foreground"
              )}
            >
              {formatHours(m)}
            </button>
          ))}
        </div>
        {activities.length > 0 && (
          <div>
            <div className="mb-1 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              Từ thư viện
            </div>
            <div className="flex max-h-24 flex-wrap gap-1 overflow-y-auto">
              {activities.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => {
                    setActivity(a);
                    setTitle(a.title);
                    if (a.estimatedMins) setMins(a.estimatedMins);
                  }}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full border py-0.5 pl-0.5 pr-2 text-[12px] transition-colors",
                    activity?.id === a.id
                      ? "border-primary bg-primary/10"
                      : "border-border hover:border-primary/50"
                  )}
                >
                  <ActivityIcon
                    name={a.icon}
                    color={a.color}
                    size="sm"
                    className="rounded-full"
                  />
                  {a.title}
                </button>
              ))}
            </div>
          </div>
        )}
        <button
          type="button"
          disabled={!title.trim() || busy}
          onClick={() => void submit()}
          className="h-8 w-full rounded-lg bg-primary text-[13px] font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-40"
        >
          {busy ? "Đang thêm…" : "Thêm (Enter)"}
        </button>
      </PopoverContent>
    </Popover>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { week = 0 } = useSearch({ strict: false }) as { week?: number };
  const weekOffset = week;
  const [weekExpanded, setWeekExpanded] = React.useState(() => {
    try {
      return (
        localStorage.getItem(`planner-week-expanded:${user?.id}`) !== "false"
      );
    } catch {
      return true;
    }
  });
  const setWeekOffset = React.useCallback(
    (value: React.SetStateAction<number>) => {
      const next = typeof value === "function" ? value(weekOffset) : value;
      void navigate({
        to: "/app/dashboard",
        search: { week: next || undefined },
        replace: true,
        resetScroll: false,
      });
    },
    [navigate, weekOffset]
  );
  const [isAddOpen, setIsAddOpen] = React.useState(false);

  const now = new Date();
  const todayKey = format(now, "yyyy-MM-dd");

  const { weekStart, weekEnd, days, taskFilters } = React.useMemo(() => {
    const { start, end } = weekRange(weekOffset);
    return {
      weekStart: start,
      weekEnd: end,
      days: Array.from({ length: 7 }, (_, i) => addDays(start, i)),
      taskFilters: weekTaskFilters(start),
    };
  }, [weekOffset]);

  const { data: todayTasks = [] } = useTasks({ scheduledDate: todayKey });
  const { data: weekTasks = [] } = useTasks(taskFilters);
  const { data: blocks = [] } = useTimeBlocksForDateRange(weekStart, weekEnd);
  const { remove: removeScheduledItem } = useScheduleDeletion();
  const { workStartHour, workEndHour, capacityMins } = useWorkHours();
  const { autoScheduleDay, schedulingDays } = useScheduleActions();
  const { list: activities, addToDates } = useActivityLibrary();

  // Warm the neighbouring weeks while the browser is idle.
  React.useEffect(() => {
    const prefetch = () => {
      for (const off of [weekOffset - 1, weekOffset + 1]) {
        const { start, end } = weekRange(off);
        const tf = weekTaskFilters(start);
        void queryClient.prefetchQuery({
          queryKey: taskKeys.list(tf),
          queryFn: async () => (await getApi().tasks.list(tf)).data ?? [],
        });
        const bf = { startTimeFrom: start, startTimeTo: end };
        void queryClient.prefetchQuery({
          queryKey: timeBlockKeys.list(bf),
          queryFn: () => getApi().timeBlocks.list(bf),
        });
      }
    };
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (w.requestIdleCallback) {
      const id = w.requestIdleCallback(prefetch);
      return () => w.cancelIdleCallback?.(id);
    }
    const t = window.setTimeout(prefetch, 800);
    return () => window.clearTimeout(t);
  }, [weekOffset, queryClient]);

  const doneToday = todayTasks.filter((t) => t.completedAt).length;
  const doneWeek = weekTasks.filter((t) => t.completedAt).length;
  const trackedMins = weekTasks.reduce(
    (sum, t) => sum + (t.actualMins ?? 0),
    0
  );
  const plannedMins = blocks.reduce(
    (sum, b) =>
      sum +
      Math.max(
        0,
        differenceInMinutes(new Date(b.endTime), new Date(b.startTime))
      ),
    0
  );
  const weeklyPct = weekTasks.length
    ? Math.round((doneWeek / weekTasks.length) * 100)
    : 0;
  const allDoneToday = todayTasks.length > 0 && doneToday === todayTasks.length;

  const startHour = 6;
  const endHour = 24;

  const weekUnblocked = React.useMemo(() => {
    const blocked = new Set(blocks.map((b) => b.taskId).filter(Boolean));
    return weekTasks.filter((t) => !t.completedAt && !blocked.has(t.id));
  }, [weekTasks, blocks]);

  const taskById = React.useMemo(
    () => new Map(weekTasks.map((t) => [t.id, t])),
    [weekTasks]
  );

  const createTimeBlock = useCreateTimeBlock();
  const updateTimeBlock = useUpdateTimeBlock();
  const moveTask = useMoveTask();
  const [selectedTask, setSelectedTask] = React.useState<Task | null>(null);
  const [preview, setPreview] = React.useState<{
    dayKey: string;
    startMin: number;
    durationMins: number;
  } | null>(null);
  // Optimistic positions for blocks moved or resized, until the refetch lands.
  const [moved, setMoved] = React.useState<
    Record<string, { start: Date; end: Date }>
  >({});
  const [quick, setQuick] = React.useState<{
    day: Date;
    dayKey: string;
    startMin: number;
    top: number;
  } | null>(null);
  const resizingRef = React.useRef(false);
  const suppressClickRef = React.useRef(false);
  const bodyRef = React.useRef<HTMLDivElement>(null);
  const pageRef = React.useRef<HTMLDivElement>(null);
  useViewScroll("dashboard-page", pageRef);
  const hasSavedGridScroll = useViewScroll("dashboard-hours", bodyRef);

  const minuteAt = (
    e: React.MouseEvent<HTMLElement>,
    grabOffsetMins: number
  ) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const raw = ((e.clientY - rect.top) / HOUR_HEIGHT) * 60 - grabOffsetMins;
    const snapped = Math.round(raw / SNAP_MINS) * SNAP_MINS;
    const max = (endHour - startHour) * 60 - SNAP_MINS;
    return startHour * 60 + Math.max(0, Math.min(max, snapped));
  };

  // Keyboard: N new task, T this week, ←/→ change week.
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        e.shiftKey ||
        isTypingTarget(e.target)
      )
        return;
      if (document.querySelector('[role="dialog"]')) return;
      if (e.key === "n" || e.key === "N") {
        e.preventDefault();
        void prefetchAddTaskModal();
        setIsAddOpen(true);
      } else if (e.key === "t" || e.key === "T") {
        setWeekOffset(0);
      } else if (e.key === "ArrowLeft") {
        setWeekOffset((w) => w - 1);
      } else if (e.key === "ArrowRight") {
        setWeekOffset((w) => w + 1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setWeekOffset]);

  // Bring the current hour into view once the grid is laid out.
  React.useEffect(() => {
    const el = bodyRef.current;
    if (!el || hasSavedGridScroll) return;
    const h = new Date().getHours();
    el.scrollTop = Math.max(0, (h - startHour - 1) * HOUR_HEIGHT);
  }, [hasSavedGridScroll, startHour]);

  const handleDragOver = (e: React.DragEvent<HTMLElement>, dayKey: string) => {
    const p = getSchedulePayload();
    if (!p) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = p.kind === "activity" ? "copy" : "move";
    const { startMin, durationMins } = fitWithinDay(
      minuteAt(e, p.kind === "block" ? p.grabOffsetMins : 0),
      p.durationMins,
      startHour * 60
    );
    if (
      !preview ||
      preview.dayKey !== dayKey ||
      preview.startMin !== startMin ||
      preview.durationMins !== durationMins
    ) {
      setPreview({ dayKey, startMin, durationMins });
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLElement>, day: Date) => {
    const p = getSchedulePayload();
    setPreview(null);
    setSchedulePayload(null);
    if (!p) return;
    e.preventDefault();
    const dayKey = format(day, "yyyy-MM-dd");
    const { startMin, durationMins } = fitWithinDay(
      minuteAt(e, p.kind === "block" ? p.grabOffsetMins : 0),
      p.durationMins,
      startHour * 60
    );
    const start = addMinutes(day, startMin);
    const end = addMinutes(start, durationMins);

    if (p.kind === "activity") {
      const activity = activities.find((a) => a.id === p.activityId);
      if (activity) {
        void addToDates(
          { ...activity, estimatedMins: durationMins },
          [dayKey],
          format(start, "HH:mm")
        );
      }
      return;
    }

    if (p.kind === "task") {
      const task =
        weekTasks.find((t) => t.id === p.taskId) ??
        todayTasks.find((t) => t.id === p.taskId);
      if (task?.scheduledDate !== dayKey) {
        moveTask.mutate({ id: p.taskId, targetDate: dayKey });
      }
      createTimeBlock.mutate({
        taskId: p.taskId,
        title: p.title,
        startTime: start,
        endTime: end,
      });
      return;
    }

    const block = blocks.find((b) => b.id === p.blockId);
    if (!block) return;
    applyBlockTimes(p.blockId, start, end);
    if (
      p.taskId &&
      format(new Date(block.startTime), "yyyy-MM-dd") !== dayKey
    ) {
      moveTask.mutate({ id: p.taskId, targetDate: dayKey });
    }
  };

  const applyBlockTimes = (id: string, start: Date, end: Date) => {
    setMoved((m) => ({ ...m, [id]: { start, end } }));
    updateTimeBlock.mutate(
      { id, data: { startTime: start, endTime: end } },
      {
        onSettled: () =>
          setMoved((m) => {
            const next = { ...m };
            delete next[id];
            return next;
          }),
      }
    );
  };

  /** Drag a block's bottom edge to change its end time (15-min snap). */
  const startResize = (
    e: React.MouseEvent,
    block: TimeBlock,
    start: Date,
    end: Date
  ) => {
    e.preventDefault();
    e.stopPropagation();
    resizingRef.current = true;
    const startY = e.clientY;
    let nextEnd = end;
    const onMove = (ev: MouseEvent) => {
      const delta =
        Math.round((((ev.clientY - startY) / HOUR_HEIGHT) * 60) / SNAP_MINS) *
        SNAP_MINS;
      const candidate = addMinutes(end, delta);
      const min = addMinutes(start, MIN_BLOCK_MINS);
      const dayEnd = addMinutes(
        new Date(start.getFullYear(), start.getMonth(), start.getDate()),
        endHour * 60
      );
      nextEnd = candidate < min ? min : candidate > dayEnd ? dayEnd : candidate;
      setMoved((m) => ({ ...m, [block.id]: { start, end: nextEnd } }));
    };
    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      resizingRef.current = false;
      suppressClickRef.current = true;
      window.setTimeout(() => (suppressClickRef.current = false), 0);
      if (nextEnd.getTime() !== end.getTime())
        applyBlockTimes(block.id, start, nextEnd);
      else
        setMoved((m) => {
          const next = { ...m };
          delete next[block.id];
          return next;
        });
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const blocksByDay = React.useMemo(() => {
    const map = new Map<string, TimeBlock[]>();
    for (const raw of blocks) {
      const o = moved[raw.id];
      const b = o ? { ...raw, startTime: o.start, endTime: o.end } : raw;
      const k = format(new Date(b.startTime), "yyyy-MM-dd");
      map.set(k, [...(map.get(k) ?? []), b]);
    }
    return map;
  }, [blocks, moved]);

  const dayLayouts = React.useMemo(
    () =>
      days.map((day) =>
        packOverlaps(
          (blocksByDay.get(format(day, "yyyy-MM-dd")) ?? []).map((block) => ({
            id: block.id,
            start: new Date(block.startTime),
            end: new Date(block.endTime),
          }))
        )
      ),
    [days, blocksByDay]
  );
  const dayWidths = dayLayouts.map(dayColumnWidth);
  const gridTemplateColumns = `56px ${dayWidths.map((width) => `minmax(${width}px, 1fr)`).join(" ")}`;
  const minGridWidth = 76 + dayWidths.reduce((sum, width) => sum + width, 0);

  const hours = Array.from(
    { length: endHour - startHour },
    (_, i) => startHour + i
  );
  const gridHeight = hours.length * HOUR_HEIGHT;
  const firstName = user?.name?.split(" ")[0];

  return (
    <div ref={pageRef} className="overview-page">
      <div className="overview-inner">
        <div className="overview-heading">
          <div className="flex min-w-0 items-center gap-2">
            <Sticker name={stickerForDate(now)} size={24} tilt={-8} />
            <div className="overview-heading-text min-w-0">
              <h1 className="truncate text-sm font-semibold tracking-tight">
                {firstName
                  ? `Không gian của ${firstName}`
                  : "Không gian của tôi"}
              </h1>
              <p className="shrink-0 text-[11px] capitalize text-muted-foreground">
                {format(now, "EEEE, d MMMM", { locale: vi })}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {allDoneToday && (
              <span className="text-xs font-medium text-emerald-500">
                Xong hết rồi ✨
              </span>
            )}
            <Dialog>
              <DialogTrigger asChild>
                <button
                  type="button"
                  className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 text-xs font-medium hover:bg-accent"
                >
                  <Flame className="h-4 w-4 text-orange-400" /> Giữ chuỗi
                </button>
              </DialogTrigger>
              <DialogContent className="max-h-[80dvh] overflow-y-auto">
                <DialogHeader>
                  <DialogTitle>Nhịp đều đặn của bạn</DialogTitle>
                  <DialogDescription>
                    Theo dõi những hoạt động bạn đã chọn để giữ chuỗi.
                  </DialogDescription>
                </DialogHeader>
                <PlanningStreakCard compact />
              </DialogContent>
            </Dialog>
          </div>
        </div>
        <div className="overview-stats">
          <StatCard
            label="Đã hoàn thành"
            shortLabel="Đã xong"
            value={`${doneToday} / ${todayTasks.length}`}
            hint="hôm nay"
            icon={CheckCircle2}
            tone="violet"
          />
          <Link
            to="/app/focus"
            search={{ date: todayKey }}
            className="min-w-0 rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary [&>div]:h-full hover:[&>div]:border-primary/50"
            title="Xem công việc và lịch sử tập trung theo ngày"
          >
            <StatCard
              label="Thời gian tập trung"
              shortLabel="Tập trung"
              value={formatHours(trackedMins)}
              hint={`tuần đang xem · dự kiến ${formatHours(plannedMins)}`}
              icon={BookOpen}
              tone="mint"
            />
          </Link>
          <StatCard
            label="Tiến độ tuần"
            shortLabel="Tuần này"
            value={`${weeklyPct}%`}
            hint={`${doneWeek}/${weekTasks.length} việc trong tuần đang xem`}
            icon={TrendingUp}
            tone="peach"
          />
        </div>

        <section className="overview-planner" aria-label="Lịch tuần tổng quan">
          <div className="overview-week-toolbar">
            <div className="overview-week-nav flex items-center gap-2">
              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  aria-label="Tuần trước"
                  title="Tuần trước (←)"
                  onClick={() => setWeekOffset((w) => w - 1)}
                  className="rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  title="Về tuần này (T)"
                  onClick={() => setWeekOffset(0)}
                  className="min-h-8 rounded-md px-2 text-sm text-muted-foreground hover:bg-accent hover:text-foreground"
                >
                  Tuần này
                </button>
                <button
                  type="button"
                  aria-label="Tuần sau"
                  title="Tuần sau (→)"
                  onClick={() => setWeekOffset((w) => w + 1)}
                  className="rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
              <span className="whitespace-nowrap text-xs text-muted-foreground">
                {format(weekStart, "d/M", { locale: vi })} –{" "}
                {format(addDays(weekStart, 6), "d/M", { locale: vi })}
              </span>
            </div>
            <div className="overview-week-actions flex items-center gap-1.5">
              <ActivityPicker date={todayKey} align="end">
                <button
                  type="button"
                  aria-label="Chọn việc hôm nay"
                  title="Chọn việc từ thư viện cho hôm nay"
                  className="inline-flex min-h-8 items-center gap-1.5 whitespace-nowrap rounded-lg bg-primary px-2.5 text-xs font-medium text-primary-foreground"
                >
                  <BookOpen className="h-3.5 w-3.5" /> Chọn việc
                </button>
              </ActivityPicker>
              <button
                type="button"
                aria-label="Tạo việc mới"
                title="Thêm công việc (N)"
                onMouseEnter={() => void prefetchAddTaskModal()}
                onClick={() => {
                  void prefetchAddTaskModal();
                  setIsAddOpen(true);
                }}
                className="inline-flex min-h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border border-border bg-card px-2.5 text-xs font-medium transition-colors hover:bg-accent"
              >
                <Plus className="h-4 w-4" />
                Việc mới
              </button>
              <button
                type="button"
                aria-expanded={weekExpanded}
                aria-controls="overview-week-planner"
                aria-label={weekExpanded ? "Thu gọn lịch tuần" : "Mở lịch tuần"}
                title={weekExpanded ? "Thu gọn lịch tuần" : "Mở lịch tuần"}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground"
                onClick={() => {
                  const next = !weekExpanded;
                  setWeekExpanded(next);
                  try {
                    localStorage.setItem(
                      `planner-week-expanded:${user?.id}`,
                      String(next)
                    );
                  } catch {
                    /* Preference is optional. */
                  }
                }}
              >
                {weekExpanded ? (
                  <ChevronUp className="h-4 w-4" />
                ) : (
                  <ChevronDown className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>
          <div
            id="overview-week-planner"
            className="overview-planner-body"
            hidden={!weekExpanded}
          >
            <div className="overview-workspace">
              <div
                ref={bodyRef}
                className="overview-schedule rounded-xl border border-border/60 bg-card"
                aria-label="Lịch kéo thả 06:00 đến 24:00"
                tabIndex={0}
              >
                <div style={{ minWidth: minGridWidth }}>
                  {/* Day headers with load bar, library picker and auto-schedule */}
                  <div
                    style={{
                      gridTemplateColumns,
                    }}
                    className="sticky top-0 z-30 grid border-b border-border/60 bg-card"
                  >
                    <div className="sticky left-0 z-40 flex items-center justify-center bg-card text-[10px] text-muted-foreground">
                      Giờ
                    </div>
                    {days.map((d, dayIndex) => {
                      const isToday = isSameDay(d, now);
                      const key = format(d, "yyyy-MM-dd");
                      const dayBlocks = blocksByDay.get(key) ?? [];
                      const dayMins = dayBlocks.reduce(
                        (s, b) =>
                          s +
                          Math.max(
                            0,
                            differenceInMinutes(
                              new Date(b.endTime),
                              new Date(b.startTime)
                            )
                          ),
                        0
                      );
                      const ratio = dayMins / capacityMins;
                      const tone = loadTone(ratio);
                      const dayTasks = weekTasks.filter(
                        (t) => t.scheduledDate === key
                      );
                      return (
                        <div
                          key={key}
                          className={cn(
                            "group/dayhead border-l border-border/60 px-1.5 pb-1 pt-2",
                            isToday ? "text-primary" : "text-muted-foreground"
                          )}
                          style={{
                            backgroundColor: `color-mix(in srgb, ${PLANNER_COLORS[dayIndex]} 9%, transparent)`,
                          }}
                        >
                          <div className="flex items-center justify-center gap-0.5 text-[13px] font-medium">
                            <span className="capitalize">
                              {format(d, "EEE", { locale: vi })}
                            </span>
                            <span
                              className={cn(
                                "ml-0.5 text-[11px]",
                                isToday
                                  ? "rounded-full bg-primary px-1.5 font-semibold text-primary-foreground"
                                  : "opacity-70"
                              )}
                            >
                              {format(d, "d")}
                            </span>
                          </div>
                          <div className="mt-1 grid grid-cols-2 gap-0.5">
                            <ActivityPicker date={key} align="center">
                              <button
                                type="button"
                                aria-label={`Thêm từ thư viện vào ${format(d, "EEEE, d/M", { locale: vi })}`}
                                title="Thêm từ thư viện"
                                className="inline-flex min-h-8 items-center justify-center gap-0.5 whitespace-nowrap rounded-md px-0.5 text-[11px] font-medium hover:bg-accent hover:text-foreground"
                              >
                                <Plus className="h-3.5 w-3.5" /> Thêm việc
                              </button>
                            </ActivityPicker>
                            <button
                              type="button"
                              aria-label={`Tự xếp lịch ${format(d, "EEEE, d/M", { locale: vi })}`}
                              title="Tự xếp lịch"
                              disabled={schedulingDays.includes(key)}
                              onClick={() =>
                                void autoScheduleDay(
                                  key,
                                  dayTasks,
                                  blocks.filter(
                                    (b) =>
                                      format(
                                        new Date(b.startTime),
                                        "yyyy-MM-dd"
                                      ) === key
                                  )
                                )
                              }
                              className="inline-flex min-h-8 items-center justify-center gap-0.5 whitespace-nowrap rounded-md px-0.5 text-[11px] font-medium hover:bg-accent hover:text-foreground disabled:cursor-wait disabled:opacity-40"
                            >
                              <Wand2 className="h-3.5 w-3.5" />
                              {schedulingDays.includes(key)
                                ? "Đang xếp…"
                                : "Xếp giờ"}
                            </button>
                          </div>
                          <div
                            className="mt-1 h-1 overflow-hidden rounded-full bg-muted"
                            title={`Đã xếp ${formatHours(dayMins)} / ${formatHours(capacityMins)}`}
                            role="meter"
                            aria-label="Mức tải trong ngày"
                            aria-valuemin={0}
                            aria-valuemax={capacityMins}
                            aria-valuenow={Math.min(dayMins, capacityMins)}
                            aria-valuetext={`Đã xếp ${formatHours(dayMins)} trong ${formatHours(capacityMins)}`}
                          >
                            <div
                              className={cn(
                                "h-full rounded-full transition-[width]",
                                tone === "ok" && "bg-emerald-400",
                                tone === "busy" && "bg-amber-400",
                                tone === "over" && "bg-red-400"
                              )}
                              style={{
                                width: `${Math.min(100, ratio * 100)}%`,
                              }}
                            />
                          </div>
                          <div className="mt-1 text-center text-[10px] tabular-nums text-muted-foreground">
                            {formatHours(dayMins)} / {formatHours(capacityMins)}
                          </div>
                          <ParallelBlocks
                            blocks={dayBlocks}
                            day={d}
                            taskById={taskById}
                            onOpenTask={setSelectedTask}
                            onDelete={removeScheduledItem}
                          />
                        </div>
                      );
                    })}
                  </div>

                  {/* Time grid (scrolls on its own) */}
                  <UnscheduledWeekRow
                    gridTemplateColumns={gridTemplateColumns}
                    days={days}
                    tasks={weekUnblocked}
                    onOpenTask={setSelectedTask}
                  />
                  <div>
                    <div style={{ gridTemplateColumns }} className="grid pb-5">
                      <div
                        className="sticky left-0 z-10 bg-card"
                        style={{ height: gridHeight }}
                      >
                        {[...hours, 24].map((h, i) => (
                          <div
                            key={h}
                            className="absolute right-2 -translate-y-1/2 text-xs tabular-nums text-muted-foreground"
                            style={{ top: i * HOUR_HEIGHT + (i === 0 ? 8 : 0) }}
                          >
                            {String(h).padStart(2, "0")}:00
                          </div>
                        ))}
                      </div>
                      {days.map((d, dayIndex) => {
                        const key = format(d, "yyyy-MM-dd");
                        const dayBlocks = blocksByDay.get(key) ?? [];
                        const isToday = isSameDay(d, now);
                        const packed = dayLayouts[dayIndex]!;
                        return (
                          <div
                            key={key}
                            className={cn(
                              "relative cursor-cell border-l border-b border-border/60",
                              isToday && "bg-primary/[0.04]"
                            )}
                            style={{
                              height: gridHeight,
                              backgroundColor: `color-mix(in srgb, ${PLANNER_COLORS[dayIndex]} ${isToday ? 7 : 2}%, transparent)`,
                            }}
                            onDragOver={(e) => handleDragOver(e, key)}
                            onDragLeave={(e) => {
                              if (
                                !e.currentTarget.contains(
                                  e.relatedTarget as Node
                                )
                              )
                                setPreview(null);
                            }}
                            onDrop={(e) => handleDrop(e, d)}
                            onClick={(e) => {
                              // Clicks inside portaled popovers bubble here through React; ignore them.
                              if (!e.currentTarget.contains(e.target as Node))
                                return;
                              if (
                                (e.target as HTMLElement).closest(
                                  "[data-block]"
                                )
                              )
                                return;
                              if (suppressClickRef.current) return;
                              const startMin = minuteAt(e, 0);
                              setQuick({
                                day: d,
                                dayKey: key,
                                startMin,
                                top:
                                  ((startMin - startHour * 60) / 60) *
                                  HOUR_HEIGHT,
                              });
                            }}
                          >
                            {/* Work hours band */}
                            <div
                              className="pointer-events-none absolute inset-x-0 bg-pastel-violet/15"
                              style={{
                                top:
                                  Math.max(0, workStartHour - startHour) *
                                  HOUR_HEIGHT,
                                height:
                                  Math.max(
                                    0,
                                    Math.min(endHour, workEndHour) -
                                      Math.max(startHour, workStartHour)
                                  ) * HOUR_HEIGHT,
                              }}
                            />
                            {hours.map((h, i) =>
                              i > 0 ? (
                                <div
                                  key={h}
                                  className={cn(
                                    "pointer-events-none absolute inset-x-0 border-t",
                                    i % 2 === 0
                                      ? "border-border/60"
                                      : "border-border/25"
                                  )}
                                  style={{ top: i * HOUR_HEIGHT }}
                                />
                              ) : null
                            )}
                            {quick?.dayKey === key && (
                              <>
                                <div
                                  className="pointer-events-none absolute inset-x-1 z-20 rounded-md border-2 border-dashed border-primary bg-primary/10"
                                  style={{
                                    top: quick.top + 1,
                                    height: HOUR_HEIGHT - 2,
                                  }}
                                />
                                <QuickCreate
                                  at={quick}
                                  onClose={() => setQuick(null)}
                                />
                              </>
                            )}
                            {preview?.dayKey === key && (
                              <div
                                className="pointer-events-none absolute inset-x-1 z-20 rounded-md border-2 border-dashed border-primary bg-primary/15 px-2 py-1 text-[11px] font-semibold text-primary"
                                style={{
                                  top:
                                    ((preview.startMin - startHour * 60) / 60) *
                                      HOUR_HEIGHT +
                                    1.5,
                                  height: Math.max(
                                    14,
                                    (preview.durationMins / 60) * HOUR_HEIGHT -
                                      3
                                  ),
                                }}
                              >
                                {dayClock(addMinutes(d, preview.startMin), d)}–
                                {dayClock(
                                  addMinutes(
                                    d,
                                    preview.startMin + preview.durationMins
                                  ),
                                  d
                                )}
                              </div>
                            )}
                            {isToday &&
                              now.getHours() >= startHour &&
                              now.getHours() < endHour && (
                                <div
                                  className="pointer-events-none absolute inset-x-0 z-10 h-0.5 bg-red-400"
                                  style={{
                                    top:
                                      (now.getHours() -
                                        startHour +
                                        now.getMinutes() / 60) *
                                      HOUR_HEIGHT,
                                  }}
                                >
                                  <span className="absolute -left-1 -top-[3px] h-2 w-2 rounded-full bg-red-400" />
                                </div>
                              )}
                            {dayBlocks.map((b) => {
                              const st = new Date(b.startTime);
                              const en = new Date(b.endTime);
                              const visibleStart = new Date(
                                Math.max(
                                  st.getTime(),
                                  addMinutes(d, startHour * 60).getTime()
                                )
                              );
                              const visibleEnd = new Date(
                                Math.min(
                                  en.getTime(),
                                  addMinutes(d, endHour * 60).getTime()
                                )
                              );
                              if (visibleEnd <= visibleStart) return null;
                              const top =
                                (visibleStart.getHours() -
                                  startHour +
                                  visibleStart.getMinutes() / 60) *
                                HOUR_HEIGHT;
                              const height = Math.max(
                                14,
                                (differenceInMinutes(visibleEnd, visibleStart) /
                                  60) *
                                  HOUR_HEIGHT -
                                  3
                              );
                              const slot = packed.get(b.id) ?? {
                                col: 0,
                                cols: 1,
                                span: 1,
                                overlaps: false,
                              };
                              const task = b.taskId
                                ? taskById.get(b.taskId)
                                : undefined;
                              const activity = activities.find(
                                (a) => a.id === task?.activityId
                              );
                              const color =
                                b.color &&
                                b.color.toUpperCase() !== SERVER_DEFAULT_COLOR
                                  ? b.color
                                  : (activity?.color ?? blockColor(b, task));
                              return (
                                <div
                                  key={b.id}
                                  data-block
                                  title={`${b.title} · ${dayClock(st, d)}–${dayClock(en, d)}${slot.overlaps ? " · Việc song song: xem danh sách ở đầu ngày" : ""} · kéo để di chuyển`}
                                  draggable
                                  onDragStart={(e) => {
                                    if (resizingRef.current) {
                                      e.preventDefault();
                                      return;
                                    }
                                    const rect =
                                      e.currentTarget.getBoundingClientRect();
                                    setSchedulePayload({
                                      kind: "block",
                                      blockId: b.id,
                                      taskId: b.taskId,
                                      durationMins: differenceInMinutes(en, st),
                                      grabOffsetMins:
                                        differenceInMinutes(visibleStart, st) +
                                        ((e.clientY - rect.top) / HOUR_HEIGHT) *
                                          60,
                                    });
                                    e.dataTransfer.effectAllowed = "move";
                                    e.dataTransfer.setData(
                                      "text/plain",
                                      b.title
                                    );
                                  }}
                                  onDragEnd={() => {
                                    setSchedulePayload(null);
                                    setPreview(null);
                                  }}
                                  className={cn(
                                    "group/block absolute z-[5] cursor-grab overflow-hidden rounded-md border font-semibold text-foreground shadow-sm transition-[filter] hover:z-[6] hover:brightness-105 active:cursor-grabbing focus-within:z-[6]",
                                    height < 26
                                      ? "text-[10.5px] leading-[13px]"
                                      : "text-[12px] leading-tight",
                                    task?.completedAt && "opacity-60"
                                  )}
                                  style={{
                                    top: top + 1.5,
                                    height,
                                    left: `calc(${(slot.col / slot.cols) * 100}% + 3px)`,
                                    width: `calc(${(slot.span / slot.cols) * 100}% - 6px)`,
                                    ...blockFill(color),
                                  }}
                                >
                                  <Link
                                    to="/app/calendar"
                                    search={{ date: key }}
                                    draggable={false}
                                    aria-label={`Mở lịch: ${b.title}`}
                                    onClick={(e) => {
                                      if (suppressClickRef.current)
                                        e.preventDefault();
                                    }}
                                    className={cn(
                                      "block h-full px-1.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary",
                                      height >= 26 && "py-1",
                                      task?.completedAt && "line-through"
                                    )}
                                  >
                                    <div className="flex items-center gap-1">
                                      <span
                                        className={cn(
                                          "min-w-0 break-words",
                                          height > 100
                                            ? "line-clamp-3"
                                            : height > 70
                                              ? "line-clamp-2"
                                              : "truncate"
                                        )}
                                      >
                                        {b.title}
                                      </span>
                                    </div>
                                    {height > 40 && (
                                      <div className="mt-0.5 text-[11px] font-normal tabular-nums opacity-80">
                                        <span>{dayClock(st, d)}</span>
                                        <span
                                          className={
                                            slot.cols > slot.span ? "block" : ""
                                          }
                                        >
                                          –{dayClock(en, d)}
                                        </span>
                                      </div>
                                    )}
                                  </Link>
                                  <button
                                    type="button"
                                    draggable={false}
                                    aria-label={`Xóa ${b.taskId ? "công việc" : "khung giờ"}: ${b.title}`}
                                    title={
                                      b.taskId
                                        ? "Xóa công việc và các khung giờ của việc này"
                                        : "Xóa khung giờ"
                                    }
                                    onPointerDown={(e) => e.stopPropagation()}
                                    onMouseDown={(e) => e.stopPropagation()}
                                    onDragStart={(e) => {
                                      e.preventDefault();
                                      e.stopPropagation();
                                    }}
                                    onClick={(e) => {
                                      e.preventDefault();
                                      e.stopPropagation();
                                      removeScheduledItem(b);
                                    }}
                                    className="absolute right-0.5 top-0.5 z-10 flex h-6 max-h-[calc(100%-2px)] w-6 items-center justify-center rounded bg-card/90 text-foreground/60 opacity-0 transition-opacity group-hover/block:opacity-100 group-focus-within/block:opacity-100 [@media(hover:none)]:opacity-100 hover:bg-destructive/15 hover:text-destructive focus-visible:outline focus-visible:outline-2 focus-visible:outline-destructive"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </button>
                                  <span
                                    role="separator"
                                    aria-label="Kéo để đổi giờ kết thúc"
                                    title="Kéo để đổi giờ kết thúc"
                                    onMouseDown={(e) =>
                                      startResize(e, b, st, en)
                                    }
                                    onClick={(e) => {
                                      e.preventDefault();
                                      e.stopPropagation();
                                    }}
                                    className="absolute inset-x-0 bottom-0 h-2 cursor-ns-resize opacity-0 transition-opacity group-hover/block:opacity-100"
                                  >
                                    <span className="mx-auto mt-[3px] block h-[3px] w-6 rounded-full bg-foreground/40" />
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
              <div className="overview-library">
                <TaskTray
                  weekUnblocked={weekUnblocked}
                  onOpenTask={setSelectedTask}
                />
              </div>
            </div>
          </div>
        </section>
      </div>

      <TaskModal
        task={selectedTask}
        open={selectedTask !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedTask(null);
        }}
      />
      <AddTaskModal
        open={isAddOpen}
        onOpenChange={setIsAddOpen}
        scheduledDate={todayKey}
      />
    </div>
  );
}
