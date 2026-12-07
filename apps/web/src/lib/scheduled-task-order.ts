/** Compare scheduled tasks first, then unscheduled tasks in manual order. */
export function compareScheduledTasks<
  T extends { id: string; position: number },
>(a: T, b: T, starts: ReadonlyMap<string, Date>) {
  const left = starts.get(a.id)?.getTime() ?? Infinity;
  const right = starts.get(b.id)?.getTime() ?? Infinity;
  return (left < right ? -1 : left > right ? 1 : 0) || a.position - b.position;
}
