import * as React from "react";
import { format, addDays, startOfWeek } from "date-fns";
import { vi } from "date-fns/locale";
import { useNavigate } from "@tanstack/react-router";
import {
  Focus,
  Calendar,
  ArrowUp,
  ArrowDown,
  CalendarArrowUp,
  Eye,
  EyeOff,
  Copy,
  Trash2,
  Archive,
  Repeat,
  Flag,
} from "lucide-react";
import type {
  Task,
  CreateTaskSeriesInput,
  TaskPriority,
} from "@open-sunsama/types";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuShortcut,
  ContextMenuTrigger,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  PriorityIcon,
  PRIORITY_LABELS,
} from "@/components/ui";
import {
  useUpdateTask,
  useDeleteTask,
  useCreateTask,
  useReorderTasks,
  useTasks,
} from "@/hooks/useTasks";
import { useAutoSchedule } from "@/hooks";
import { useSubtasks } from "@/hooks/useSubtasks";
import { useCreateTaskSeries } from "@/hooks/useTaskSeries";
import { formatShortcut, SHORTCUTS } from "@/hooks/useKeyboardShortcuts";
import { toast } from "@/hooks/use-toast";
import { RepeatConfigDialog } from "./repeat-config-popover";
import { cn } from "@/lib/utils";

const PRIORITIES: TaskPriority[] = ["P0", "P1", "P2", "P3"];

interface TaskContextMenuProps {
  task: Task;
  children: React.ReactNode;
  onEdit?: () => void;
  onFocus?: () => void;
}

export function TaskContextMenu({
  task,
  children,
  onEdit: _onEdit,
  onFocus: _onFocus,
}: TaskContextMenuProps) {
  const navigate = useNavigate();
  const updateTask = useUpdateTask();
  const deleteTask = useDeleteTask();
  const createTask = useCreateTask();
  const reorderTasks = useReorderTasks();
  const autoSchedule = useAutoSchedule();
  const createTaskSeries = useCreateTaskSeries();

  // State for repeat config dialog
  const [repeatDialogOpen, setRepeatDialogOpen] = React.useState(false);

  // Fetch tasks for the same date/backlog to support reordering
  const { data: tasksInSameList } = useTasks(
    task.scheduledDate
      ? { scheduledDate: task.scheduledDate }
      : { backlog: true }
  );

  // Fetch subtasks to check if the task has any
  const { data: subtasks } = useSubtasks(task.id);
  const hasSubtasks = subtasks && subtasks.length > 0;

  const handleFocus = () => {
    // Navigate to focus mode for this task
    navigate({ to: "/app/focus/$taskId", params: { taskId: task.id } });
  };

  const handleAddToCalendar = async () => {
    const today = format(new Date(), "yyyy-MM-dd");
    const isToday = task.scheduledDate === today || !task.scheduledDate;
    let currentTime: string | undefined;
    if (isToday) {
      const now = new Date();
      currentTime = `${now.getHours().toString().padStart(2, "0")}:${now.getMinutes().toString().padStart(2, "0")}`;
    }
    await autoSchedule.mutateAsync({ taskId: task.id, currentTime });
  };

  const handleMoveToTop = async () => {
    if (!tasksInSameList || tasksInSameList.length === 0) return;

    // Get all incomplete tasks sorted by position
    const incompleteTasks = tasksInSameList
      .filter((t) => !t.completedAt)
      .sort((a, b) => (a.position ?? 0) - (b.position ?? 0));

    // Move current task to top
    const newOrder = [
      task.id,
      ...incompleteTasks.filter((t) => t.id !== task.id).map((t) => t.id),
    ];

    const dateKey = task.scheduledDate || "backlog";
    await reorderTasks.mutateAsync({ date: dateKey, taskIds: newOrder });

    toast({
      title: "Đã chuyển lên đầu",
      description: `"${task.title}" đã lên đầu danh sách.`,
    });
  };

  const handleMoveToBottom = async () => {
    if (!tasksInSameList || tasksInSameList.length === 0) return;

    // Get all incomplete tasks sorted by position
    const incompleteTasks = tasksInSameList
      .filter((t) => !t.completedAt)
      .sort((a, b) => (a.position ?? 0) - (b.position ?? 0));

    // Move current task to bottom
    const newOrder = [
      ...incompleteTasks.filter((t) => t.id !== task.id).map((t) => t.id),
      task.id,
    ];

    const dateKey = task.scheduledDate || "backlog";
    await reorderTasks.mutateAsync({ date: dateKey, taskIds: newOrder });

    toast({
      title: "Đã chuyển xuống cuối",
      description: `"${task.title}" đã xuống cuối danh sách.`,
    });
  };

  const handleDeferToNextWeek = async () => {
    // Calculate next Monday relative to the task's current scheduled date
    const referenceDate = task.scheduledDate
      ? new Date(task.scheduledDate + "T00:00:00")
      : new Date();
    const nextMonday = addDays(
      startOfWeek(referenceDate, { weekStartsOn: 1 }),
      7
    );
    const nextMondayStr = format(nextMonday, "yyyy-MM-dd");

    await updateTask.mutateAsync({
      id: task.id,
      data: { scheduledDate: nextMondayStr },
    });

    toast({
      title: "Đã hoãn công việc",
      description: `"${task.title}" đã chuyển sang ${format(nextMonday, "EEEE, d/M", { locale: vi })}.`,
    });
  };

  const handleDeferToBacklog = async () => {
    if (task.scheduledDate === null) return;

    await updateTask.mutateAsync({
      id: task.id,
      data: { scheduledDate: null },
    });

    toast({
      title: "Đã hoãn công việc",
      description: `"${task.title}" đã chuyển về Chưa lên lịch.`,
    });
  };

  const handlePriorityChange = async (priority: TaskPriority) => {
    await updateTask.mutateAsync({
      id: task.id,
      data: { priority },
    });

    toast({
      title: "Đã cập nhật ưu tiên",
      description: `Ưu tiên của "${task.title}" là ${PRIORITY_LABELS[priority]}.`,
    });
  };

  const handleToggleHideSubtasks = async () => {
    const newHiddenState = !task.subtasksHidden;
    await updateTask.mutateAsync({
      id: task.id,
      data: { subtasksHidden: newHiddenState },
    });
    toast({
      title: newHiddenState ? "Đã ẩn việc con" : "Đã hiện việc con",
    });
  };

  const handleDuplicate = async () => {
    await createTask.mutateAsync({
      title: task.title,
      notes: task.notes ?? undefined,
      activityId: task.activityId ?? undefined,
      priority: task.priority,
      scheduledDate: task.scheduledDate ?? undefined,
      estimatedMins: task.estimatedMins ?? undefined,
    });

    toast({
      title: "Đã nhân bản công việc",
      description: `Đã tạo bản sao của "${task.title}".`,
    });
  };

  const handleRepeatSave = async (config: CreateTaskSeriesInput) => {
    // Create a series with task details
    await createTaskSeries.mutateAsync({
      ...config,
      title: task.title,
      notes: task.notes ?? undefined,
      priority: task.priority,
      estimatedMins: task.estimatedMins ?? undefined,
    });
  };

  const handleDelete = async () => {
    await deleteTask.mutateAsync(task.id);
  };

  return (
    <>
      <ContextMenu>
        <ContextMenuTrigger asChild>{children}</ContextMenuTrigger>
        <ContextMenuContent className="w-56">
          {/* Focus */}
          <ContextMenuItem onClick={handleFocus}>
            <Focus className="mr-2 h-4 w-4" />
            Tập trung
            <ContextMenuShortcut>
              {SHORTCUTS.focus && formatShortcut(SHORTCUTS.focus)}
            </ContextMenuShortcut>
          </ContextMenuItem>

          {/* Add to calendar */}
          <ContextMenuItem onClick={handleAddToCalendar}>
            <Calendar className="mr-2 h-4 w-4" />
            Thêm vào lịch
            <ContextMenuShortcut>
              {SHORTCUTS.addToCalendar &&
                formatShortcut(SHORTCUTS.addToCalendar)}
            </ContextMenuShortcut>
          </ContextMenuItem>

          <ContextMenuSeparator />

          {/* Move to top */}
          <ContextMenuItem onClick={handleMoveToTop}>
            <ArrowUp className="mr-2 h-4 w-4" />
            Chuyển lên đầu
            <ContextMenuShortcut>
              {SHORTCUTS.moveToTop && formatShortcut(SHORTCUTS.moveToTop)}
            </ContextMenuShortcut>
          </ContextMenuItem>

          {/* Move to bottom */}
          <ContextMenuItem onClick={handleMoveToBottom}>
            <ArrowDown className="mr-2 h-4 w-4" />
            Chuyển xuống cuối
            <ContextMenuShortcut>
              {SHORTCUTS.moveToBottom && formatShortcut(SHORTCUTS.moveToBottom)}
            </ContextMenuShortcut>
          </ContextMenuItem>

          <ContextMenuSeparator />

          {/* Defer to next week */}
          <ContextMenuItem onClick={handleDeferToNextWeek}>
            <CalendarArrowUp className="mr-2 h-4 w-4" />
            Hoãn sang tuần sau
            <ContextMenuShortcut>
              {SHORTCUTS.deferToNextWeek &&
                formatShortcut(SHORTCUTS.deferToNextWeek)}
            </ContextMenuShortcut>
          </ContextMenuItem>

          <ContextMenuItem onClick={handleDeferToBacklog}>
            <Archive className="mr-2 h-4 w-4" />
            Chuyển về Chưa lên lịch
            <ContextMenuShortcut>
              {SHORTCUTS.moveToBacklog &&
                formatShortcut(SHORTCUTS.moveToBacklog)}
            </ContextMenuShortcut>
          </ContextMenuItem>

          <ContextMenuSeparator />

          {/* Priority */}
          <ContextMenuSub>
            <ContextMenuSubTrigger>
              <Flag className="mr-2 h-4 w-4" />
              Ưu tiên
            </ContextMenuSubTrigger>
            <ContextMenuSubContent>
              {PRIORITIES.map((priority) => (
                <ContextMenuItem
                  key={priority}
                  onClick={() => handlePriorityChange(priority)}
                  className={cn(
                    "gap-2",
                    task.priority === priority && "bg-accent"
                  )}
                >
                  <PriorityIcon priority={priority} />
                  <span>{PRIORITY_LABELS[priority]}</span>
                </ContextMenuItem>
              ))}
            </ContextMenuSubContent>
          </ContextMenuSub>

          <ContextMenuSeparator />

          {/* Hide subtasks - only show if task has subtasks */}
          {hasSubtasks && (
            <ContextMenuItem onClick={handleToggleHideSubtasks}>
              {task.subtasksHidden ? (
                <Eye className="mr-2 h-4 w-4" />
              ) : (
                <EyeOff className="mr-2 h-4 w-4" />
              )}
              {task.subtasksHidden ? "Hiện việc con" : "Ẩn việc con"}
              <ContextMenuShortcut>
                {SHORTCUTS.hideSubtasks &&
                  formatShortcut(SHORTCUTS.hideSubtasks)}
              </ContextMenuShortcut>
            </ContextMenuItem>
          )}

          {/* Duplicate */}
          <ContextMenuItem onClick={handleDuplicate}>
            <Copy className="mr-2 h-4 w-4" />
            Nhân bản
            <ContextMenuShortcut>
              {SHORTCUTS.duplicate && formatShortcut(SHORTCUTS.duplicate)}
            </ContextMenuShortcut>
          </ContextMenuItem>

          {/* Repeat - only show if task is not already part of a series */}
          {!task.seriesId && (
            <ContextMenuItem onSelect={() => setRepeatDialogOpen(true)}>
              <Repeat className="mr-2 h-4 w-4" />
              Lặp lại...
            </ContextMenuItem>
          )}

          <ContextMenuSeparator />

          {/* Remove from tasks */}
          <ContextMenuItem
            onClick={handleDelete}
            className="text-destructive focus:text-destructive focus:bg-destructive/10"
          >
            <Trash2 className="mr-2 h-4 w-4" />
            Xóa công việc
            <ContextMenuShortcut>
              {SHORTCUTS.deleteTask && formatShortcut(SHORTCUTS.deleteTask)}
            </ContextMenuShortcut>
          </ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>

      {/* Repeat Config Dialog - rendered outside context menu */}
      {!task.seriesId && (
        <RepeatConfigDialog
          title={task.title}
          initialConfig={{
            notes: task.notes ?? undefined,
            priority: task.priority,
            estimatedMins: task.estimatedMins ?? undefined,
          }}
          onSave={handleRepeatSave}
          open={repeatDialogOpen}
          onOpenChange={setRepeatDialogOpen}
        />
      )}
    </>
  );
}
