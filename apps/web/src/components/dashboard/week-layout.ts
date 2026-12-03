/**
 * Pure scheduling helpers for the dashboard's weekly grid: side-by-side
 * packing of overlapping blocks, free-slot placement for auto-scheduling,
 * and the daily load.
 */
import { addMinutes, differenceInMinutes } from "date-fns";

export interface Interval {
  id: string;
  start: Date;
  end: Date;
}

export interface PackedSlot {
  /** Zero-based column within its overlap cluster. */
  col: number;
  /** Number of columns in the cluster. */
  cols: number;
  /** True when this block shares time with another block. */
  overlaps: boolean;
}

/**
 * Column packing: blocks that overlap are laid out side by side. Each
 * cluster of transitively-overlapping blocks gets as many columns as it
 * needs; a block takes the first column that is free at its start.
 */
export function packOverlaps(items: Interval[]): Map<string, PackedSlot> {
  const sorted = [...items].sort(
    (a, b) => a.start.getTime() - b.start.getTime() || b.end.getTime() - a.end.getTime()
  );
  const result = new Map<string, PackedSlot>();
  let cluster: { item: Interval; col: number }[] = [];
  let colEnds: number[] = [];
  let clusterEnd = -Infinity;

  const flush = () => {
    const cols = colEnds.length;
    for (const { item, col } of cluster) {
      const overlaps = cluster.some(
        (o) => o.item.id !== item.id && o.item.start < item.end && item.start < o.item.end
      );
      result.set(item.id, { col, cols, overlaps });
    }
    cluster = [];
    colEnds = [];
    clusterEnd = -Infinity;
  };

  for (const item of sorted) {
    const s = item.start.getTime();
    if (s >= clusterEnd && cluster.length) flush();
    let col = colEnds.findIndex((end) => end <= s);
    if (col === -1) {
      col = colEnds.length;
      colEnds.push(item.end.getTime());
    } else {
      colEnds[col] = item.end.getTime();
    }
    cluster.push({ item, col });
    clusterEnd = Math.max(clusterEnd, item.end.getTime());
  }
  if (cluster.length) flush();
  return result;
}

export interface PlaceRequest {
  id: string;
  mins: number;
}

/**
 * Greedy placement inside [windowStart, windowEnd): longest first, each into
 * the earliest gap that fits with `bufferMins` around existing blocks.
 * Returns the placements and the ids that did not fit.
 */
export function placeInFreeSlots(
  requests: PlaceRequest[],
  busy: { start: Date; end: Date }[],
  windowStart: Date,
  windowEnd: Date,
  bufferMins = 10,
  snapMins = 5
): { placed: { id: string; start: Date; end: Date }[]; unplaced: string[] } {
  const taken = busy
    .map((b) => ({ start: addMinutes(b.start, -bufferMins), end: addMinutes(b.end, bufferMins) }))
    .sort((a, b) => a.start.getTime() - b.start.getTime());
  const placed: { id: string; start: Date; end: Date }[] = [];
  const unplaced: string[] = [];
  const snap = (d: Date) => {
    const m = d.getMinutes() % snapMins;
    return m ? addMinutes(d, snapMins - m) : d;
  };

  for (const req of [...requests].sort((a, b) => b.mins - a.mins)) {
    let cursor = snap(windowStart);
    let slot: { start: Date; end: Date } | null = null;
    for (const t of [...taken].sort((a, b) => a.start.getTime() - b.start.getTime())) {
      if (differenceInMinutes(t.start, cursor) >= req.mins) break;
      if (t.end > cursor) cursor = snap(t.end);
    }
    const end = addMinutes(cursor, req.mins);
    if (end <= windowEnd) slot = { start: cursor, end };
    if (!slot) {
      unplaced.push(req.id);
      continue;
    }
    placed.push({ id: req.id, ...slot });
    taken.push({ start: addMinutes(slot.start, -bufferMins), end: addMinutes(slot.end, bufferMins) });
  }
  return { placed, unplaced };
}

/** Load tone for a day: green under 80%, amber 80–100%, red above. */
export function loadTone(ratio: number): "ok" | "busy" | "over" {
  if (ratio > 1) return "over";
  if (ratio >= 0.8) return "busy";
  return "ok";
}

export function formatHours(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = Math.round(mins % 60);
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h${String(m).padStart(2, "0")}`;
}
