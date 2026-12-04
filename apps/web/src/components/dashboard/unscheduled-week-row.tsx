import type { Task } from "@open-sunsama/types";
import { format } from "date-fns";
import { Trash2 } from "lucide-react";
import { useDeleteTask } from "@/hooks/useTasks";
import { setSchedulePayload, DEFAULT_TASK_MINS } from "./schedule-dnd";

export function UnscheduledWeekRow({
  days,
  tasks,
  onOpenTask,
  gridTemplateColumns,
}: {
  days: Date[];
  tasks: Task[];
  onOpenTask: (task: Task) => void;
  gridTemplateColumns?: string;
}) {
  const deletion = useDeleteTask();
  if (!tasks.length) return null;
  return (
    <div
      aria-label="Công việc chưa xếp giờ trong tuần"
      style={{
        gridTemplateColumns,
        scrollbarGutter: "stable",
        overflowY: "hidden",
      }}
      className="grid grid-cols-[56px_repeat(7,minmax(0,1fr))] border-y border-border/60 bg-primary/[0.025]"
    >
      <div className="px-1 py-3 text-center text-[10px] font-medium leading-tight text-muted-foreground">
        Chưa
        <br />
        xếp giờ
      </div>
      {days.map((day) => {
        const key = format(day, "yyyy-MM-dd");
        const items = tasks.filter((task) => task.scheduledDate === key);
        return (
          <div
            key={key}
            className="max-h-28 space-y-1 overflow-y-auto border-l border-border/60 p-1.5"
          >
            {items.map((task) => (
              <div
                key={task.id}
                draggable
                onDragStart={(event) => {
                  setSchedulePayload({
                    kind: "task",
                    taskId: task.id,
                    title: task.title,
                    durationMins: task.estimatedMins ?? DEFAULT_TASK_MINS,
                  });
                  event.dataTransfer.effectAllowed = "move";
                  event.dataTransfer.setData("text/plain", task.title);
                }}
                onDragEnd={() => setSchedulePayload(null)}
                className="flex items-center rounded-md border border-primary/15 bg-primary/5 text-[11px] text-foreground"
              >
                <button
                  type="button"
                  onClick={() => onOpenTask(task)}
                  title={`${task.title} · Chưa xếp giờ, kéo vào lịch để xếp`}
                  aria-label={`Công việc chưa xếp giờ: ${task.title}`}
                  className="min-h-7 min-w-0 flex-1 truncate px-1.5 text-left"
                >
                  {task.title}
                </button>
                <button
                  type="button"
                  draggable={false}
                  aria-label={`Xóa công việc: ${task.title}`}
                  title="Xóa công việc trên các màn"
                  onPointerDown={(event) => event.stopPropagation()}
                  onClick={(event) => {
                    event.stopPropagation();
                    deletion.mutate(task.id);
                  }}
                  className="flex h-7 w-6 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))}
            {!items.length && (
              <span className="block py-1 text-center text-xs text-muted-foreground/40">
                —
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}
