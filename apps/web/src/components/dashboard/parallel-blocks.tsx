import type { Task, TimeBlock } from "@open-sunsama/types";
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { format } from "date-fns";
import { Layers3, Trash2 } from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { dayClock } from "./week-layout";

/** A readable agenda for crowded days, without hiding any calendar blocks. */
export function ParallelBlocks({
  blocks,
  day,
  taskById,
  onOpenTask,
  onDelete,
}: {
  blocks: TimeBlock[];
  day: Date;
  taskById: Map<string, Task>;
  onOpenTask: (task: Task) => void;
  onDelete: (block: TimeBlock) => void;
}) {
  const [open, setOpen] = useState(false);
  const parallel = blocks
    .filter((block) =>
      blocks.some(
        (other) =>
          other.id !== block.id &&
          new Date(other.startTime) < new Date(block.endTime) &&
          new Date(block.startTime) < new Date(other.endTime)
      )
    )
    .sort((a, b) => +new Date(a.startTime) - +new Date(b.startTime));
  if (!parallel.length) return <div className="h-7" />;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="mx-auto flex h-7 max-w-full items-center gap-1 rounded-full bg-primary/10 px-2 text-xs font-medium text-primary hover:bg-primary/20"
          aria-label={`${parallel.length} overlapping tasks on ${format(day, "d/M")}`}
        >
          <Layers3 className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">{parallel.length} overlapping tasks</span>
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="center"
        className="w-80 max-w-[calc(100vw-24px)] p-3"
      >
        <h3 className="font-semibold">Overlapping tasks · {format(day, "d/M")}</h3>
        <p className="mt-1 text-xs text-muted-foreground">
          Tasks can share a time slot. Select a task for details.
        </p>
        <div className="mt-3 max-h-72 space-y-2 overflow-y-auto">
          {parallel.map((block) => {
            const task = block.taskId ? taskById.get(block.taskId) : undefined;
            const content = (
              <>
                <span className="block break-words text-sm font-medium">
                  {block.title}
                </span>
                <span className="text-xs tabular-nums text-muted-foreground">
                  {dayClock(new Date(block.startTime), day)}–
                  {dayClock(new Date(block.endTime), day)}
                </span>
              </>
            );
            return (
              <div
                key={block.id}
                className="flex items-center gap-2 rounded-xl border border-primary/10 bg-primary/5 p-2"
              >
                {task ? (
                  <button
                    type="button"
                    className="min-w-0 flex-1 text-left hover:text-primary"
                    onClick={() => {
                      setOpen(false);
                      onOpenTask(task);
                    }}
                  >
                    {content}
                  </button>
                ) : (
                  <Link
                    className="min-w-0 flex-1 hover:text-primary"
                    to="/app/calendar"
                    search={{ date: format(day, "yyyy-MM-dd") }}
                  >
                    {content}
                  </Link>
                )}
                <button
                  type="button"
                  aria-label={`Delete ${block.title}`}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                  onClick={() => onDelete(block)}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            );
          })}
        </div>
        <Link
          className="mt-3 block rounded-lg bg-primary/10 px-3 py-2 text-center text-sm font-medium text-primary hover:bg-primary/20"
          to="/app/calendar"
          search={{ date: format(day, "yyyy-MM-dd") }}
        >
          Open this day in Calendar
        </Link>
      </PopoverContent>
    </Popover>
  );
}
