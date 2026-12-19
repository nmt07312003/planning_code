import * as React from "react";
import { Link } from "@tanstack/react-router";
import { CalendarPlus, GripVertical, Plus, Search } from "lucide-react";
import type { LibraryActivity, Task } from "@open-sunsama/types";
import {
  DEFAULT_ACTIVITY_MINS,
  useActivityLibrary,
} from "@/hooks/useActivityLibrary";
import { ActivityIcon } from "@/components/activities/activity-icons";
import { activitySearchText } from "@/components/activities/activity-picker";
import { Sticker, type StickerName } from "@/components/stickers";
import { useCompleteTask, useCreateTask, useTasks } from "@/hooks/useTasks";
import { parseDuration } from "@/lib/parse-duration";
import { cn } from "@/lib/utils";
import { DEFAULT_TASK_MINS, setSchedulePayload } from "./schedule-dnd";

const ActivityScheduleDialog = React.lazy(() =>
  import("@/components/activities/activity-schedule-dialog").then((m) => ({
    default: m.ActivityScheduleDialog,
  }))
);

function formatMinutes(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h${m}`;
}

/**
 * "Ôn Kubernetes 1h30" → { title: "Ôn Kubernetes", mins: 90 }.
 * The last word counts as an estimate only when it reads as a duration.
 */
export function splitTitleAndDuration(input: string): {
  title: string;
  mins: number | null;
} {
  const text = input.trim();
  const idx = text.lastIndexOf(" ");
  if (idx > 0) {
    const mins = parseDuration(text.slice(idx + 1));
    if (mins !== null) return { title: text.slice(0, idx).trim(), mins };
  }
  return { title: text, mins: null };
}

function TrayTask({
  task,
  onOpen,
}: {
  task: Task;
  onOpen: (task: Task) => void;
}) {
  const complete = useCompleteTask();
  const [dragging, setDragging] = React.useState(false);
  return (
    <div
      draggable
      onDragStart={(e) => {
        setSchedulePayload({
          kind: "task",
          taskId: task.id,
          title: task.title,
          durationMins: task.estimatedMins ?? DEFAULT_TASK_MINS,
        });
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", task.title);
        setDragging(true);
      }}
      onDragEnd={() => {
        setSchedulePayload(null);
        setDragging(false);
      }}
      className={cn(
        "group flex cursor-grab items-center gap-2 rounded-lg border border-border/60 bg-background/40 px-2 py-2 text-[13px] transition-colors hover:border-primary/50 active:cursor-grabbing",
        dragging && "opacity-40"
      )}
    >
      <GripVertical className="h-3.5 w-3.5 shrink-0 text-muted-foreground/60" />
      <button
        type="button"
        aria-label="Đánh dấu hoàn thành"
        onClick={() => complete.mutate({ id: task.id, completed: true })}
        className="h-4 w-4 shrink-0 rounded-full border border-muted-foreground/50 transition-colors hover:border-primary hover:bg-primary/20"
      />
      <button
        type="button"
        onClick={() => onOpen(task)}
        className="min-w-0 flex-1 truncate text-left"
        title={task.title}
      >
        {task.title}
      </button>
      <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[11px] tabular-nums text-muted-foreground">
        {formatMinutes(task.estimatedMins ?? DEFAULT_TASK_MINS)}
      </span>
    </div>
  );
}

/** A library activity: drag onto the schedule to create a task + time block. */
function TrayActivity({
  activity,
  onSchedule,
}: {
  activity: LibraryActivity;
  onSchedule: () => void;
}) {
  const [dragging, setDragging] = React.useState(false);
  const mins = activity.estimatedMins ?? DEFAULT_ACTIVITY_MINS;
  return (
    <div
      draggable
      title={`${activity.title} · kéo vào lịch để thêm vào ngày đó`}
      onDragStart={(e) => {
        setSchedulePayload({
          kind: "activity",
          activityId: activity.id,
          title: activity.title,
          durationMins: mins,
        });
        e.dataTransfer.effectAllowed = "copyMove";
        e.dataTransfer.setData("text/plain", activity.title);
        setDragging(true);
      }}
      onDragEnd={() => {
        setSchedulePayload(null);
        setDragging(false);
      }}
      className={cn(
        "flex cursor-grab items-center gap-2 rounded-lg border border-border/60 bg-background/40 px-2 py-2 text-sm transition-colors hover:border-primary/50 active:cursor-grabbing",
        dragging && "opacity-40"
      )}
    >
      <GripVertical className="h-3.5 w-3.5 shrink-0 text-muted-foreground/60" />
      <ActivityIcon name={activity.icon} color={activity.color} size="sm" />
      <div className="min-w-0 flex-1">
        <span className="block break-words">{activity.title}</span>
        <span className="text-xs tabular-nums text-muted-foreground">
          {formatMinutes(mins)}
        </span>
      </div>
      <button
        type="button"
        aria-label={`Chọn ngày cho ${activity.title}`}
        title="Chọn ngày để thêm việc"
        onClick={onSchedule}
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-pastel-violet text-pastel-violet-fg hover:bg-accent"
      >
        <CalendarPlus className="h-4 w-4" />
      </button>
    </div>
  );
}

/**
 * Right-hand tray on the dashboard: add personal tasks to the backlog and
 * drag them (or this week's unblocked tasks) onto the weekly schedule.
 */
export function TaskTray({
  weekUnblocked,
  onOpenTask,
}: {
  weekUnblocked: Task[];
  onOpenTask: (task: Task) => void;
}) {
  const [value, setValue] = React.useState("");
  const [tab, setTab] = React.useState<"library" | "tasks">("library");
  const [query, setQuery] = React.useState("");
  const [scheduling, setScheduling] = React.useState<LibraryActivity | null>(
    null
  );
  const createTask = useCreateTask();
  const { data: backlog = [] } = useTasks({ backlog: true, completed: false });
  const openBacklog = backlog.filter((t) => !t.completedAt);
  const parsed = splitTitleAndDuration(value);
  const { list: activities } = useActivityLibrary();
  const visibleActivities = activities.filter((a) =>
    activitySearchText(a.title).includes(activitySearchText(query.trim()))
  );

  const submit = () => {
    if (!parsed.title || createTask.isPending) return;
    createTask.mutate(
      {
        title: parsed.title,
        ...(parsed.mins ? { estimatedMins: parsed.mins } : {}),
      },
      { onSuccess: () => setValue("") }
    );
  };

  return (
    <div
      className="overview-task-tray flex h-full min-h-0 flex-col rounded-xl border border-border/60 bg-card p-3"
      aria-label="Thư viện kéo thả"
    >
      <h2 className="text-sm font-semibold">Góc công việc</h2>
      <p className="mt-1 text-xs text-muted-foreground">
        Kéo việc vào lịch hoặc chọn ngày từ thư viện.
      </p>
      <div
        role="group"
        aria-label="Danh sách công việc"
        className="mt-2 grid shrink-0 grid-cols-2 gap-1 rounded-lg bg-muted p-1"
      >
        {(
          [
            ["library", "Thư viện"],
            ["tasks", "Việc cần xếp"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={tab === id}
            onClick={() => setTab(id)}
            className={cn(
              "min-h-8 rounded-md px-2 text-xs font-medium",
              tab === id
                ? "bg-card text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto pr-1">
        {tab === "tasks" && (
          <>
            <form
              className="mt-3 flex items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                submit();
              }}
            >
              <input
                value={value}
                aria-label="Tên việc và thời lượng"
                onChange={(e) => setValue(e.target.value)}
                placeholder="Việc mới, vd: Đọc sách 30m"
                className="h-9 min-w-0 flex-1 rounded-lg border border-border bg-background/60 px-3 text-[13px] outline-none placeholder:text-muted-foreground/70 focus:border-primary"
              />
              <button
                type="submit"
                aria-label="Thêm công việc"
                disabled={!parsed.title || createTask.isPending}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-40"
              >
                <Plus className="h-4 w-4" />
              </button>
            </form>
            {parsed.mins !== null && parsed.title && (
              <p className="mt-1 text-[11px] text-muted-foreground">
                Ước lượng: {formatMinutes(parsed.mins)}
              </p>
            )}

            <Section title="Chưa lên lịch" count={openBacklog.length}>
              {openBacklog.length === 0 ? (
                <Empty sticker="pencil">
                  Chưa có công việc nào. Thêm ở ô phía trên.
                </Empty>
              ) : (
                openBacklog.map((t) => (
                  <TrayTask key={t.id} task={t} onOpen={onOpenTask} />
                ))
              )}
            </Section>

            <Section
              title="Tuần này, chưa xếp giờ"
              count={weekUnblocked.length}
            >
              {weekUnblocked.length === 0 ? (
                <Empty sticker="star">
                  Mọi công việc tuần này đều đã có khung giờ.
                </Empty>
              ) : (
                weekUnblocked.map((t) => (
                  <TrayTask key={t.id} task={t} onOpen={onOpenTask} />
                ))
              )}
            </Section>
          </>
        )}

        {tab === "library" && (
          <>
            <Link
              to="/app/activities"
              className="mt-3 inline-flex min-h-9 items-center justify-center gap-1 rounded-lg border border-border text-sm font-medium text-primary hover:bg-accent"
            >
              <Plus className="h-4 w-4" /> Tạo mẫu việc
            </Link>
            {activities.length > 0 && (
              <label className="mt-3 flex items-center gap-2 rounded-lg border border-border px-2 focus-within:border-primary">
                <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
                <input
                  aria-label="Tìm trong góc thư viện"
                  placeholder="Tìm việc…"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  className="h-9 min-w-0 flex-1 bg-transparent text-sm outline-none"
                />
              </label>
            )}
            <Section title="Việc dùng lại" count={visibleActivities.length}>
              {activities.length === 0 ? (
                <Empty sticker="book">
                  Chưa có hoạt động nào.{" "}
                  <Link
                    to="/app/activities"
                    className="text-primary hover:underline"
                  >
                    Tạo trong Thư viện
                  </Link>
                </Empty>
              ) : visibleActivities.length === 0 ? (
                <Empty>Không có việc khớp từ khóa.</Empty>
              ) : (
                visibleActivities.map((a) => (
                  <TrayActivity
                    key={a.id}
                    activity={a}
                    onSchedule={() => setScheduling(a)}
                  />
                ))
              )}
            </Section>
          </>
        )}
      </div>
      {scheduling && (
        <React.Suspense
          fallback={
            <p role="status" className="mt-2 text-sm text-muted-foreground">
              Đang mở lịch…
            </p>
          }
        >
          <ActivityScheduleDialog
            activity={scheduling}
            open
            onOpenChange={(open) => {
              if (!open) setScheduling(null);
            }}
          />
        </React.Suspense>
      )}
    </div>
  );
}

function Section({
  title,
  count,
  children,
}: {
  title: string;
  count: number;
  children: React.ReactNode;
}) {
  return (
    <div className="mt-4">
      <div className="mb-2 flex items-center gap-2 text-sm font-medium text-muted-foreground">
        {title}
        <span className="rounded bg-muted px-1.5 text-xs">{count}</span>
      </div>
      <div className="flex flex-col gap-2">{children}</div>
    </div>
  );
}

function Empty({
  children,
  sticker,
}: {
  children: React.ReactNode;
  sticker?: StickerName;
}) {
  return (
    <div className="flex items-center gap-2 py-2 text-sm text-muted-foreground">
      {sticker && <Sticker name={sticker} size={26} tilt={-8} />}
      <p>{children}</p>
    </div>
  );
}
