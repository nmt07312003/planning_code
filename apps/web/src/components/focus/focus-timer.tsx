import { TIME_EDIT_KEYS } from "@/hooks/useKeyboardShortcuts";
import * as React from "react";
import { FocusSessionEditor } from "./focus-session-editor";
import { currentRunSeconds } from "@/lib/focus-session-duration";
import { Pause, Play } from "lucide-react";
import type { Task } from "@open-sunsama/types";
import { cn } from "@/lib/utils";
import {
  TimeDropdown,
  type TimeDropdownRef,
} from "@/components/ui/time-dropdown";
import { WithShortcut } from "@/components/ui/with-shortcut";
import { Sticker } from "@/components/stickers";
import { useTaskTimerDisplay } from "@/components/kanban/task-time-badge";
import {
  formatClock,
  isSingleClick,
  useTaskTimerToggle,
} from "@/hooks/useTaskTimerToggle";

interface FocusTimerProps {
  task: Task;
  onActualMinsChange: (mins: number | null) => void;
  onPlannedMinsChange: (mins: number | null) => void;
  /** Ref to expose timer controls (toggle function) */
  timerRef?: React.RefObject<FocusTimerRef | null>;
}

export interface FocusTimerRef {
  toggle: () => void;
  isRunning: boolean;
  openActualTimeDropdown: () => void;
  openPlannedTimeDropdown: () => void;
}

const label = "text-xs font-medium text-muted-foreground";
const value =
  "min-h-10 rounded-lg px-1 font-sans text-[28px] font-medium leading-10 tabular-nums tracking-normal";

/**
 * Focus mode's timer, laid out like Sunsama's: Actual and Planned side by
 * side with a Start / Stop button. It reads and writes the same task data
 * as the board and the task modal, so all three always agree.
 */
export function FocusTimer({
  task,
  onPlannedMinsChange,
  timerRef,
}: FocusTimerProps) {
  const { isTimerRunning, liveSeconds } = useTaskTimerDisplay(task);
  const toggleTimer = useTaskTimerToggle();
  const [editing, setEditing] = React.useState(false);
  const plannedTimeRef = React.useRef<TimeDropdownRef>(null);

  const toggle = React.useCallback(
    () => void toggleTimer(task.id),
    [toggleTimer, task.id]
  );

  React.useImperativeHandle(
    timerRef,
    () => ({
      toggle,
      isRunning: isTimerRunning,
      openActualTimeDropdown: () => setEditing(true),
      openPlannedTimeDropdown: () => plannedTimeRef.current?.open(),
    }),
    [toggle, isTimerRunning]
  );

  const runSeconds = isTimerRunning
    ? currentRunSeconds(liveSeconds, task.timerAccumulatedSeconds ?? 0)
    : 0;
  const planned = (task.estimatedMins ?? 0) * 60;
  const over = isTimerRunning && planned > 0 && liveSeconds > planned;

  return (
    <div className="w-full rounded-2xl border border-border/60 bg-card p-5 shadow-sm">
      <div className="mb-5 flex items-center gap-3">
        <Sticker
          name={isTimerRunning ? "workhard" : "cat"}
          size={76}
          tilt={-5}
        />
        <div className="min-w-0">
          <span className="inline-block rounded-full bg-pastel-violet px-2.5 py-1 text-xs font-medium text-pastel-violet-fg">
            {isTimerRunning ? "Chế độ cày bài" : "Góc tập trung"}
          </span>
          <p className="mt-2 text-base font-semibold">
            {isTimerRunning
              ? "Đang cày, đừng réo."
              : "Nạp năng lượng, rồi chiến!"}
          </p>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">
            Một việc một lúc. Bạn làm được mà.
          </p>
        </div>
      </div>
      <div className="grid grid-cols-2 items-center gap-3 rounded-xl bg-muted/50 px-2 py-4">
        {isTimerRunning ? (
          <div className="flex flex-col items-center gap-1">
            <span className={label}>Phiên đang chạy</span>
            <span
              className={cn(
                value,
                over ? "text-amber-500" : "text-emerald-500"
              )}
              aria-live="off"
            >
              {formatClock(runSeconds)}
            </span>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-1">
            <span className={label}>Thực tế ca này</span>
            <button
              type="button"
              onClick={() => setEditing(true)}
              className={cn(value, "hover:bg-accent")}
              aria-label="Sửa thời gian tập trung"
            >
              {formatClock(
                task.timerAccumulatedSeconds || (task.actualMins ?? 0) * 60
              )}
            </button>
          </div>
        )}
        <TimeDropdown
          ref={plannedTimeRef}
          value={task.estimatedMins ?? null}
          onChange={onPlannedMinsChange}
          label="Dự kiến"
          dropdownHeader="Dự kiến"
          shortcutHint={TIME_EDIT_KEYS.planned.toUpperCase()}
          placeholder="--:--"
          className={cn(value, "text-muted-foreground")}
        />
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>
          Tổng ca này:{" "}
          {formatClock(
            isTimerRunning
              ? liveSeconds
              : task.timerAccumulatedSeconds || (task.actualMins ?? 0) * 60
          )}
        </span>
        <button
          type="button"
          onClick={() => setEditing(true)}
          className="text-primary hover:underline"
        >
          Sửa thời gian
        </button>
      </div>
      <FocusSessionEditor
        task={task}
        open={editing}
        onOpenChange={setEditing}
      />
      {over && (
        <p className="mt-3 text-sm text-amber-600 dark:text-amber-300">
          Tổng ca này đã vượt thời gian dự kiến. Bạn có thể nghỉ một chút nhé.
        </p>
      )}
      <WithShortcut
        label={isTimerRunning ? "Dừng hẹn giờ" : "Bắt đầu hẹn giờ"}
        keys={["Space"]}
      >
        <button
          type="button"
          onClick={(e) => isSingleClick(e) && toggle()}
          aria-label={isTimerRunning ? "Dừng hẹn giờ" : "Bắt đầu hẹn giờ"}
          className={cn(
            "mt-4 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border px-4 text-sm font-semibold transition-colors",
            isTimerRunning
              ? "border-pastel-mint bg-pastel-mint text-pastel-mint-fg hover:brightness-95"
              : "border-primary bg-primary text-primary-foreground hover:opacity-90"
          )}
        >
          {isTimerRunning ? (
            <Pause className="h-4 w-4" />
          ) : (
            <Play className="h-4 w-4" />
          )}
          {isTimerRunning ? "Tạm dừng" : "Bắt đầu tập trung"}
        </button>
      </WithShortcut>
      <p className="mt-2 text-center text-xs text-muted-foreground">
        Phím Space để {isTimerRunning ? "tạm dừng" : "bắt đầu"}
      </p>
    </div>
  );
}
