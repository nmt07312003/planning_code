import * as React from "react";
import { useParams, useNavigate } from "@tanstack/react-router";
import {
  ArrowLeft,
  Loader2,
  Check,
  X,
  Calendar,
  MoreHorizontal,
  Trash2,
  Copy,
  BookOpen,
  ListChecks,
  PenLine,
} from "lucide-react";
import { format, parse, addDays, startOfWeek } from "date-fns";
import { vi } from "date-fns/locale";
import {
  useTask,
  useUpdateTask,
  useTasks,
  useCreateTask,
  useDeleteTask,
  useCompleteTask,
} from "@/hooks/useTasks";
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui";
import { FocusTimer, FocusSubtasks, CalendarSidebar } from "@/components/focus";
import { NotesField } from "@/components/ui/notes-field";
import { WithShortcut } from "@/components/ui/with-shortcut";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { PriorityIcon, PRIORITY_META } from "@/components/ui/priority-badge";
import { PriorityMenu } from "@/components/kanban/priority-menu";
import { SubtaskSizeContext } from "@/components/kanban/subtask-size";
import type { FocusTimerRef } from "@/components/focus/focus-timer";
import {
  shouldIgnoreShortcut,
  matchesTimeEditShortcut,
} from "@/hooks/useKeyboardShortcuts";
import { cn } from "@/lib/utils";
import { TaskSeriesBanner } from "@/components/kanban/task-series-banner";
import { toast } from "@/hooks/use-toast";
import type { TaskPriority } from "@open-sunsama/types";
import { PlannerWatermark } from "@/components/layout/planner-watermark";

/**
 * Full-screen focus mode view for a single task
 * Clean, minimal design focused on the task at hand
 */
export default function FocusPage() {
  const { taskId } = useParams({ from: "/app/focus/$taskId" });
  const navigate = useNavigate();
  const { data: task, isLoading, error } = useTask(taskId);
  const updateTask = useUpdateTask();
  const completeTask = useCompleteTask();

  const [notes, setNotes] = React.useState("");
  const [isCalendarOpen, setIsCalendarOpen] = React.useState(false);
  const [wasCompleted, setWasCompleted] = React.useState(false);
  const [editingTitle, setEditingTitle] = React.useState(false);
  const [priorityOpen, setPriorityOpen] = React.useState(false);
  const [titleValue, setTitleValue] = React.useState("");
  const titleInputRef = React.useRef<HTMLInputElement>(null);

  // Timer ref to expose toggle function for keyboard shortcut
  const timerRef = React.useRef<FocusTimerRef | null>(null);

  // Fetch today's tasks to find next incomplete task
  const today = format(new Date(), "yyyy-MM-dd");
  const { data: todayTasks = [] } = useTasks({ scheduledDate: today });

  // Get incomplete tasks sorted by position (excluding current)
  const nextIncompleteTask = React.useMemo(() => {
    const incompleteTasks = todayTasks
      .filter((t) => !t.completedAt && t.id !== taskId)
      .sort((a, b) => a.position - b.position);
    return incompleteTasks[0] ?? null;
  }, [todayTasks, taskId]);

  // Track if task was just completed to trigger auto-navigation
  React.useEffect(() => {
    if (task?.completedAt && !wasCompleted) {
      setWasCompleted(true);
      // Small delay for visual feedback before switching
      const timer = setTimeout(() => {
        if (nextIncompleteTask) {
          navigate({
            to: "/app/focus/$taskId",
            params: { taskId: nextIncompleteTask.id },
          });
        } else {
          navigate({ to: "/app/focus/complete" });
        }
      }, 800);
      return () => clearTimeout(timer);
    }
    if (!task?.completedAt) {
      setWasCompleted(false);
    }
    return undefined;
  }, [task?.completedAt, wasCompleted, nextIncompleteTask, navigate]);

  // Sync notes and title with task data
  React.useEffect(() => {
    if (task?.notes) {
      setNotes(task.notes);
    }
    if (task?.title) {
      setTitleValue(task.title);
    }
  }, [task?.notes, task?.title]);

  // --- Handlers needed by keyboard shortcuts (must be declared before useEffect) ---
  const createTask = useCreateTask();
  const deleteTask = useDeleteTask();

  const handleScheduledDateChange = React.useCallback(
    (newDate: string | null) => {
      if (task) {
        updateTask.mutate({ id: task.id, data: { scheduledDate: newDate } });
      }
    },
    [task, updateTask]
  );

  const goBack = React.useCallback(() => {
    if (window.history.length > 1) {
      window.history.back();
    } else {
      navigate({ to: "/app" });
    }
  }, [navigate]);

  const handleDelete = React.useCallback(() => {
    if (!task) return;
    if (confirm("Bạn chắc chắn muốn xóa công việc này?")) {
      deleteTask.mutate(task.id);
      goBack();
    }
  }, [task, deleteTask, goBack]);

  const handleDuplicate = React.useCallback(() => {
    if (!task) return;
    createTask.mutate({
      title: task.title,
      notes: task.notes ?? undefined,
      activityId: task.activityId ?? undefined,
      priority: task.priority,
      scheduledDate: task.scheduledDate ?? undefined,
      estimatedMins: task.estimatedMins ?? undefined,
    });
    toast({ title: "Đã nhân bản công việc" });
  }, [task, createTask]);

  // Handle keyboard shortcuts (Esc to close, Space to toggle timer, E/W for time editing)
  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Check if we should ignore (typing in input/textarea)
      if (e.defaultPrevented || shouldIgnoreShortcut(e)) return;

      // Esc to close focus mode (popovers and menus keep their own Escape)
      if (e.key === "Escape") {
        goBack();
        return;
      }

      // Space to toggle timer
      if (
        (e.key === " " || e.code === "Space") &&
        !(e.target instanceof Element && e.target.closest("button")) &&
        !e.repeat &&
        !e.shiftKey &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey
      ) {
        e.preventDefault();
        timerRef.current?.toggle();
        return;
      }

      // W to edit actual time (only when timer is not running)
      if (matchesTimeEditShortcut(e, "actual")) {
        if (!timerRef.current?.isRunning) {
          e.preventDefault();
          timerRef.current?.openActualTimeDropdown();
        }
        return;
      }

      // E to edit planned time
      if (matchesTimeEditShortcut(e, "planned")) {
        e.preventDefault();
        timerRef.current?.openPlannedTimeDropdown();
        return;
      }

      // D - Snooze one day
      if (e.key === "d" || e.key === "D") {
        e.preventDefault();
        const tomorrow = addDays(new Date(), 1);
        handleScheduledDateChange(format(tomorrow, "yyyy-MM-dd"));
        toast({
          title: "Đã hoãn một ngày",
          description: `Đã xếp vào ${format(tomorrow, "EEEE, d/M", { locale: vi })}.`,
        });
        return;
      }

      // Shift+Z - Move to next week
      if ((e.key === "z" || e.key === "Z") && e.shiftKey) {
        e.preventDefault();
        const nextMonday = addDays(
          startOfWeek(new Date(), { weekStartsOn: 1 }),
          7
        );
        handleScheduledDateChange(format(nextMonday, "yyyy-MM-dd"));
        toast({
          title: "Đã chuyển sang tuần sau",
          description: `Đã xếp vào ${format(nextMonday, "EEEE, d/M", { locale: vi })}.`,
        });
        return;
      }

      // Z - Move to backlog
      if ((e.key === "z" || e.key === "Z") && !e.shiftKey) {
        e.preventDefault();
        handleScheduledDateChange(null);
        toast({ title: "Đã chuyển về Chưa lên lịch" });
        return;
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [navigate, goBack, handleScheduledDateChange]);

  // Auto-save notes on blur with debounce
  const saveNotesTimeoutRef = React.useRef<NodeJS.Timeout | null>(null);

  const handleNotesChange = React.useCallback(
    (newNotes: string) => {
      setNotes(newNotes);

      // Debounce the save
      if (saveNotesTimeoutRef.current) {
        clearTimeout(saveNotesTimeoutRef.current);
      }

      saveNotesTimeoutRef.current = setTimeout(() => {
        if (task && newNotes !== task.notes) {
          updateTask.mutate({
            id: task.id,
            data: { notes: newNotes || null },
          });
        }
      }, 1000);
    },
    [task, updateTask]
  );

  // Cleanup timeout on unmount
  React.useEffect(() => {
    return () => {
      if (saveNotesTimeoutRef.current) {
        clearTimeout(saveNotesTimeoutRef.current);
      }
    };
  }, []);

  const handleTitleSave = React.useCallback(() => {
    const trimmed = titleValue.trim();
    if (task && trimmed && trimmed !== task.title) {
      updateTask.mutate({ id: task.id, data: { title: trimmed } });
    }
    setEditingTitle(false);
  }, [task, titleValue, updateTask]);

  const handleToggleComplete = React.useCallback(() => {
    if (task) {
      // Use completeTask (POST /tasks/:id/complete) which auto-stops
      // any running timer and saves actualMins on the server
      completeTask.mutate({ id: task.id, completed: !task.completedAt });
    }
  }, [task, completeTask]);

  const handleActualMinsChange = React.useCallback(
    (mins: number | null) => {
      if (task) {
        updateTask.mutate({ id: task.id, data: { actualMins: mins } });
      }
    },
    [task, updateTask]
  );

  const handlePlannedMinsChange = React.useCallback(
    (mins: number | null) => {
      if (task) {
        updateTask.mutate({ id: task.id, data: { estimatedMins: mins } });
      }
    },
    [task, updateTask]
  );

  const handlePriorityChange = React.useCallback(
    (newPriority: TaskPriority) => {
      if (task) {
        updateTask.mutate({ id: task.id, data: { priority: newPriority } });
      }
    },
    [task, updateTask]
  );

  const handleClose = React.useCallback(() => {
    goBack();
  }, [goBack]);

  // Loading state
  if (isLoading) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-background">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  // Error state
  if (error || !task) {
    return (
      <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-background">
        <p className="text-muted-foreground">Không tìm thấy công việc</p>
        <Button variant="outline" size="sm" onClick={handleClose}>
          <ArrowLeft className="mr-2 h-4 w-4" />
          Quay lại công việc
        </Button>
      </div>
    );
  }

  const isCompleted = !!task.completedAt;

  const scheduled = task.scheduledDate
    ? parse(task.scheduledDate, "yyyy-MM-dd", new Date())
    : null;

  return (
    <div className="fixed inset-0 z-50 overflow-auto bg-canvas">
      {/* Top bar: back on the left, actions on the right, no chrome. */}
      <div className="sticky top-0 z-10 flex h-14 items-center justify-between border-b border-border/40 bg-canvas/95 px-4 backdrop-blur-xs sm:px-6">
        <WithShortcut label="Quay lại" keys={["Esc"]} side="bottom">
          <button
            onClick={handleClose}
            className="flex h-8 items-center gap-1.5 rounded-md px-2 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" />
            Quay lại
          </button>
        </WithShortcut>
        <span className="hidden items-center gap-2 rounded-full bg-pastel-violet px-3 py-1.5 text-sm font-medium text-pastel-violet-fg sm:inline-flex">
          <BookOpen className="h-4 w-4" /> Một việc một lúc
        </span>
        <div className="flex items-center gap-0.5">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                aria-label="Thao tác khác"
                className="flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              >
                <MoreHorizontal className="h-4 w-4" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={handleDuplicate}>
                <Copy className="mr-2 h-4 w-4" />
                Nhân bản
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={handleDelete}
                className="text-destructive focus:text-destructive"
              >
                <Trash2 className="mr-2 h-4 w-4" />
                Xóa
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <WithShortcut label="Đóng" keys={["Esc"]} side="bottom">
            <button
              onClick={handleClose}
              aria-label="Thoát chế độ tập trung"
              className="flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          </WithShortcut>
        </div>
      </div>

      <div className="mx-auto max-w-5xl px-5 pb-8 pt-6 sm:px-8 sm:pt-[6vh]">
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <section className="min-w-0 lg:col-start-1 lg:row-start-1">
            <div className="flex min-w-0 flex-1 items-start gap-3">
              <WithShortcut
                label={
                  isCompleted ? "Đánh dấu chưa xong" : "Hoàn thành công việc"
                }
                shortcut="completeTask"
              >
                <button
                  onClick={handleToggleComplete}
                  role="checkbox"
                  aria-checked={isCompleted}
                  aria-label={
                    isCompleted ? "Đánh dấu chưa xong" : "Hoàn thành công việc"
                  }
                  className={cn(
                    "mt-1.5 flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full border-[1.5px] transition-all active:scale-90",
                    isCompleted
                      ? "border-emerald-500 bg-emerald-500 text-white"
                      : "border-muted-foreground/40 text-muted-foreground/40 hover:border-emerald-500 hover:text-emerald-500"
                  )}
                >
                  <Check className="h-3.5 w-3.5" strokeWidth={3} />
                </button>
              </WithShortcut>

              {editingTitle ? (
                <input
                  ref={titleInputRef}
                  type="text"
                  value={titleValue}
                  onChange={(e) => setTitleValue(e.target.value)}
                  onBlur={handleTitleSave}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleTitleSave();
                    if (e.key === "Escape") {
                      setTitleValue(task.title);
                      setEditingTitle(false);
                    }
                  }}
                  autoFocus
                  data-escape-local="true"
                  aria-label="Tên công việc"
                  className="min-w-0 flex-1 border-none bg-transparent text-[28px] font-medium leading-10 tracking-tight outline-hidden focus:ring-0 sm:text-[34px]"
                />
              ) : (
                <h1
                  onClick={() => !isCompleted && setEditingTitle(true)}
                  className={cn(
                    "min-w-0 flex-1 cursor-text break-words text-[28px] font-medium leading-10 tracking-tight sm:text-[34px]",
                    isCompleted && "text-muted-foreground line-through"
                  )}
                >
                  {task.title}
                </h1>
              )}
            </div>

            {/* Quiet details under the title: priority and day. */}
            <div className="mt-3 flex flex-wrap items-center gap-1 pl-[30px] text-sm text-muted-foreground">
              <Popover open={priorityOpen} onOpenChange={setPriorityOpen}>
                <PopoverTrigger asChild>
                  <button className="flex items-center gap-1.5 rounded-md px-2 py-1 transition-colors hover:bg-accent hover:text-foreground">
                    <PriorityIcon priority={task.priority} />
                    {task.priority} {PRIORITY_META[task.priority].description}
                  </button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <PriorityMenu
                    value={task.priority}
                    onChange={(p) => {
                      handlePriorityChange(p);
                      setPriorityOpen(false);
                    }}
                  />
                </PopoverContent>
              </Popover>
              {scheduled && (
                <span className="flex items-center gap-1.5 px-2 py-1">
                  <Calendar className="h-3.5 w-3.5" />
                  {format(scheduled, "EEE, d/M", { locale: vi })}
                </span>
              )}
            </div>

            {task.seriesId && (
              <div className="mt-4 pl-[38px]">
                <TaskSeriesBanner task={task} />
              </div>
            )}
          </section>

          <div className="min-w-0 lg:sticky lg:top-20 lg:col-start-2 lg:row-start-1 lg:row-span-3">
            <FocusTimer
              task={task}
              onActualMinsChange={handleActualMinsChange}
              onPlannedMinsChange={handlePlannedMinsChange}
              timerRef={timerRef}
            />
          </div>

          <SubtaskSizeContext.Provider value="lg">
            <div className="min-w-0 rounded-xl border border-border/60 bg-card p-4 lg:col-start-1 lg:row-start-2">
              <h2 className="mb-3 flex items-center gap-2 text-sm font-medium">
                <ListChecks className="h-4 w-4 text-pastel-mint-fg" />
                Từng bước nhỏ
              </h2>
              <FocusSubtasks taskId={task.id} />
            </div>
          </SubtaskSizeContext.Provider>

          <div className="min-w-0 rounded-xl border border-border/60 bg-card px-4 pb-2 pt-4 lg:col-start-1 lg:row-start-3">
            <h2 className="mb-2 flex items-center gap-2 text-sm font-medium">
              <PenLine className="h-4 w-4 text-pastel-violet-fg" />
              Góc ghi chú
            </h2>
            <NotesField
              notes={notes}
              onChange={handleNotesChange}
              onBlur={() => undefined}
              placeholder="Ghi chú…"
              minHeight="160px"
            />
          </div>
        </div>
        <div className="mt-8">
          <PlannerWatermark />
        </div>
      </div>

      {/* Calendar sidebar on hover */}
      <CalendarSidebar
        isOpen={isCalendarOpen}
        onOpenChange={setIsCalendarOpen}
        currentTaskId={task.id}
      />
    </div>
  );
}
