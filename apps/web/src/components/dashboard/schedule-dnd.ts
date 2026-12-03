/**
 * Shared state for dragging tasks and time blocks onto the dashboard's
 * weekly schedule. HTML5 drag events don't expose dataTransfer contents
 * during dragover, so the payload lives here for the length of a drag.
 */
export type SchedulePayload =
  | { kind: "task"; taskId: string; title: string; durationMins: number }
  | {
      kind: "activity";
      /** Library activity id; dropping creates a task + time block. */
      activityId: string;
      title: string;
      durationMins: number;
    }
  | {
      kind: "block";
      blockId: string;
      taskId: string | null;
      durationMins: number;
      /** Minutes between the block's start and where it was grabbed. */
      grabOffsetMins: number;
    };

let current: SchedulePayload | null = null;

export function setSchedulePayload(p: SchedulePayload | null) {
  current = p;
}

export function getSchedulePayload(): SchedulePayload | null {
  return current;
}

export const DEFAULT_TASK_MINS = 60;
export const SNAP_MINS = 15;
