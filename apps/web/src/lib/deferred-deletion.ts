export interface PendingDeletion {
  key: string;
  title: string;
  taskId: string | null;
  blockId: string;
  phase: "waiting" | "deleting";
}

/** Delay the destructive request so undo preserves the original record in full. */
export class DeferredDeletionQueue {
  private items: PendingDeletion[] = [];
  private timers = new Map<string, ReturnType<typeof setTimeout>>();
  private listeners = new Set<() => void>();

  getSnapshot = () => this.items;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  private emit() {
    this.listeners.forEach((listener) => listener());
  }

  add(
    item: Omit<PendingDeletion, "phase">,
    execute: () => Promise<unknown>,
    onError: (error: unknown) => void,
    onCommit: () => void,
    delay = 8000
  ): boolean {
    if (this.items.some((entry) => entry.key === item.key)) return false;
    this.items = [...this.items, { ...item, phase: "waiting" }];
    this.timers.set(
      item.key,
      setTimeout(async () => {
        this.timers.delete(item.key);
        this.items = this.items.map((entry) =>
          entry.key === item.key ? { ...entry, phase: "deleting" } : entry
        );
        this.emit();
        onCommit();
        try {
          await execute();
        } catch (error) {
          onError(error);
        } finally {
          this.items = this.items.filter((entry) => entry.key !== item.key);
          this.emit();
        }
      }, delay)
    );
    this.emit();
    return true;
  }

  undo = (key: string): boolean => {
    const timer = this.timers.get(key);
    if (timer === undefined) return false;
    clearTimeout(timer);
    this.timers.delete(key);
    this.items = this.items.filter((entry) => entry.key !== key);
    this.emit();
    return true;
  };
}

const queues = new WeakMap<object, DeferredDeletionQueue>();
export function getDeletionQueue(cache: object) {
  let queue = queues.get(cache);
  if (!queue) {
    queue = new DeferredDeletionQueue();
    queues.set(cache, queue);
  }
  return queue;
}

export function visibleTasks<T extends { id: string }>(
  tasks: T[],
  pending: PendingDeletion[]
): T[] {
  const ids = new Set(pending.map((item) => item.taskId).filter(Boolean));
  if (ids.size === 0) return tasks;
  const visible = tasks.filter((task) => !ids.has(task.id));
  return visible.length === tasks.length ? tasks : visible;
}

export function visibleBlocks<T extends { id: string; taskId: string | null }>(
  blocks: T[],
  pending: PendingDeletion[]
): T[] {
  if (pending.length === 0) return blocks;
  const ids = new Set(pending.map((item) => item.blockId));
  const tasks = new Set(pending.map((item) => item.taskId).filter(Boolean));
  const visible = blocks.filter(
    (block) => !ids.has(block.id) && !tasks.has(block.taskId)
  );
  return visible.length === blocks.length ? blocks : visible;
}
