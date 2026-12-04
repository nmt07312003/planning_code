/**
 * Scheduling actions for the dashboard grid. They call the API directly and
 * refresh the task and time-block caches once, so each action shows a
 * single summary toast instead of one per created item.
 */
import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import { addMinutes, format, parse } from "date-fns";
import type { Task, TaskPriority, TimeBlock } from "@open-sunsama/types";
import { getApi } from "@/lib/api";
import { taskKeys, timeBlockKeys } from "@/lib/query-keys";
import { toast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { dayClock, placeInFreeSlots } from "@/components/dashboard/week-layout";

export const AUTO_SCHEDULE_BUFFER_MINS = 10;
const DEFAULT_MINS = 60;

export function useWorkHours() {
  const { user } = useAuth();
  const start = user?.preferences?.workStartHour ?? 9;
  const end = user?.preferences?.workEndHour ?? 17;
  const capacityMins = end > start ? (end - start) * 60 : 8 * 60;
  return {
    workStartHour: start,
    workEndHour: end > start ? end : start + 8,
    capacityMins,
  };
}

export function useScheduleActions() {
  const queryClient = useQueryClient();
  const { workStartHour, workEndHour } = useWorkHours();
  const schedulingRef = React.useRef(new Set<string>());
  const [schedulingDays, setSchedulingDays] = React.useState<string[]>([]);

  const refresh = React.useCallback(
    () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: taskKeys.all }),
        queryClient.invalidateQueries({ queryKey: timeBlockKeys.all }),
      ]),
    [queryClient]
  );

  /** Create a task on `start`'s day plus a time block at `start`. */
  const createTaskAt = React.useCallback(
    async (input: {
      title: string;
      start: Date;
      mins: number;
      color?: string;
      priority?: TaskPriority;
      notes?: string;
      activityId?: string;
    }) => {
      const api = getApi();
      try {
        const task = await api.tasks.create({
          title: input.title,
          ...(input.activityId ? { activityId: input.activityId } : {}),
          scheduledDate: format(input.start, "yyyy-MM-dd"),
          estimatedMins: input.mins,
          ...(input.priority ? { priority: input.priority } : {}),
          ...(input.notes ? { notes: input.notes } : {}),
        });
        await api.timeBlocks.create({
          taskId: task.id,
          title: input.title,
          startTime: input.start,
          endTime: addMinutes(input.start, input.mins),
          ...(input.color ? { color: input.color } : {}),
        });
        toast({
          title: `Đã thêm "${input.title}"`,
          description: `${dayClock(input.start, input.start)}–${dayClock(addMinutes(input.start, input.mins), input.start)}`,
        });
      } catch (error) {
        toast({
          variant: "destructive",
          title: "Không tạo được công việc",
          description:
            error instanceof Error ? error.message : "Lỗi không xác định",
        });
      } finally {
        await refresh();
      }
    },
    [refresh]
  );

  /**
   * Place a day's open tasks without a time block into free slots within
   * work hours: longest first, around existing blocks with a buffer.
   */
  const autoScheduleDay = React.useCallback(
    async (dayKey: string, dayTasks: Task[], dayBlocks: TimeBlock[]) => {
      if (schedulingRef.current.has(dayKey)) return;
      schedulingRef.current.add(dayKey);
      setSchedulingDays([...schedulingRef.current]);
      try {
        const blocked = new Set(dayBlocks.map((b) => b.taskId).filter(Boolean));
        const candidates = dayTasks.filter(
          (t) => !t.completedAt && !blocked.has(t.id)
        );
        if (candidates.length === 0) {
          toast({
            title: "Không có gì để xếp",
            description: "Mọi công việc của ngày này đã có khung giờ.",
          });
          return;
        }
        const day = parse(dayKey, "yyyy-MM-dd", new Date());
        const windowStart = new Date(day);
        windowStart.setHours(workStartHour, 0, 0, 0);
        const now = new Date();
        // Never place into the past on today.
        const from =
          format(now, "yyyy-MM-dd") === dayKey && now > windowStart
            ? now
            : windowStart;
        const windowEnd = new Date(day);
        windowEnd.setHours(workEndHour, 0, 0, 0);

        const { placed, unplaced } = placeInFreeSlots(
          candidates.map((t) => ({
            id: t.id,
            mins: t.estimatedMins ?? DEFAULT_MINS,
          })),
          dayBlocks.map((b) => ({
            start: new Date(b.startTime),
            end: new Date(b.endTime),
          })),
          from,
          windowEnd,
          AUTO_SCHEDULE_BUFFER_MINS
        );

        // The server has no batch endpoint, so blocks are created one by one.
        const byId = new Map(candidates.map((t) => [t.id, t]));
        let created = 0;
        let lastError: unknown = null;
        for (const p of placed) {
          try {
            await getApi().timeBlocks.create({
              taskId: p.id,
              title: byId.get(p.id)?.title ?? "Công việc",
              startTime: p.start,
              endTime: p.end,
            });
            created++;
          } catch (error) {
            lastError = error;
          }
        }
        await refresh();
        if (lastError && created === 0) {
          toast({
            variant: "destructive",
            title: "Tự xếp lịch thất bại",
            description:
              lastError instanceof Error
                ? lastError.message
                : "Lỗi không xác định",
          });
          return;
        }
        toast({
          title: created
            ? `Đã xếp ${created} công việc`
            : "Không còn chỗ trống",
          description:
            unplaced.length || lastError
              ? `${unplaced.length + placed.length - created} việc chưa được xếp. Kiểm tra giờ trống hoặc thử lại.`
              : "Tất cả đã có khung giờ.",
        });
      } finally {
        schedulingRef.current.delete(dayKey);
        setSchedulingDays([...schedulingRef.current]);
      }
    },
    [refresh, workStartHour, workEndHour]
  );

  return { createTaskAt, autoScheduleDay, schedulingDays };
}
