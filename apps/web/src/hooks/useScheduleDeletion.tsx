import { useQueryClient } from "@tanstack/react-query";
import type { TimeBlock } from "@open-sunsama/types";
import { ToastAction } from "@/components/ui/toast";
import { toast } from "@/hooks/use-toast";
import { getApi } from "@/lib/api";
import { usePendingDeletions } from "@/hooks/usePendingDeletions";
import { purgeDeletedTask } from "@/lib/deleted-task-cache";
import { taskKeys, timeBlockKeys } from "@/lib/query-keys";

export function useScheduleDeletion() {
  const client = useQueryClient();
  const { store, pending } = usePendingDeletions();
  const undo = (key: string) => {
    if (store.undo(key))
      toast({
        title: "Undone",
        description: "Your task and its time blocks have been kept.",
      });
  };

  const enqueue = (block: Pick<TimeBlock, "id" | "taskId" | "title">) => {
    const key = block.taskId ? `task:${block.taskId}` : `block:${block.id}`;
    let notice: ReturnType<typeof toast> | undefined;
    const added = store.add(
      { key, title: block.title, taskId: block.taskId, blockId: block.id },
      async () => {
        const api = getApi();
        if (block.taskId) {
          await api.tasks.delete(block.taskId);
          purgeDeletedTask(client, block.taskId);
        } else {
          await api.timeBlocks.delete(block.id);
        }
        client.setQueriesData<TimeBlock[]>(
          { queryKey: timeBlockKeys.lists() },
          (old) =>
            old?.filter(
              (item) =>
                item.id !== block.id &&
                (!block.taskId || item.taskId !== block.taskId)
            )
        );
        client.removeQueries({ queryKey: timeBlockKeys.detail(block.id) });
        await Promise.all([
          client.invalidateQueries({ queryKey: taskKeys.all }),
          client.invalidateQueries({ queryKey: timeBlockKeys.all }),
        ]);
      },
      (error) =>
        toast({
          variant: "destructive",
          title: "Deletion failed. The task is visible again.",
          description:
            error instanceof Error ? error.message : "Please try again.",
        }),
      () => notice?.dismiss()
    );
    if (added)
      notice = toast({
        title: `Removed “${block.title}”`,
        description: "Deletes in 8 seconds. Library templates will be kept.",
        duration: 8000,
        action: (
          <ToastAction altText="Undo deletion" onClick={() => undo(key)}>
            Undo
          </ToastAction>
        ),
      });
  };

  const removeTask = (id: string, title = "Tasks") =>
    enqueue({ id: "", taskId: id, title });
  const removeBlock = (id: string, title = "Time blocks") =>
    enqueue({ id, taskId: null, title });
  return { pending, remove: enqueue, removeTask, removeBlock, undo };
}
