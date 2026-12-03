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
        title: "Đã hoàn tác",
        description: "Công việc và khung giờ vẫn được giữ nguyên.",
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
          title: "Chưa xóa được, việc đã hiện lại",
          description:
            error instanceof Error ? error.message : "Bạn thử lại nhé.",
        }),
      () => notice?.dismiss()
    );
    if (added)
      notice = toast({
        title: `Đã gỡ “${block.title}”`,
        description: "Sẽ xóa sau 8 giây. Thư viện hoạt động vẫn được giữ.",
        duration: 8000,
        action: (
          <ToastAction altText="Hoàn tác xóa" onClick={() => undo(key)}>
            Hoàn tác
          </ToastAction>
        ),
      });
  };

  const removeTask = (id: string, title = "Công việc") =>
    enqueue({ id: "", taskId: id, title });
  const removeBlock = (id: string, title = "Khung giờ") =>
    enqueue({ id, taskId: null, title });
  return { pending, remove: enqueue, removeTask, removeBlock, undo };
}
