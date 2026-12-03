import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { LibraryActivity, Task } from "@open-sunsama/types";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
} from "@/components/ui";
import { getApi } from "@/lib/api";
import { taskKeys } from "@/lib/query-keys";
import { toast } from "@/hooks/use-toast";

/** A title can suggest candidates, but only the user's selection creates an association. */
export function ActivityTaskLinkDialog({
  activity,
  tasks,
  open,
  onOpenChange,
}: {
  activity: LibraryActivity;
  tasks: Task[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const qc = useQueryClient();
  const [search, setSearch] = React.useState(activity.title);
  const initial = () =>
    new Set(tasks.filter((t) => t.activityId === activity.id).map((t) => t.id));
  const [baseline, setBaseline] = React.useState(initial);
  const [selected, setSelected] = React.useState(initial);
  const [busy, setBusy] = React.useState(false);
  const submitting = React.useRef(false);
  const candidates = tasks.filter(
    (t) => !t.activityId || t.activityId === activity.id
  );
  const matches = candidates
    .filter((t) =>
      `${t.title} ${t.scheduledDate ?? ""}`
        .toLocaleLowerCase("vi")
        .includes(search.trim().toLocaleLowerCase("vi"))
    )
    .sort((a, b) =>
      (b.scheduledDate ?? "").localeCompare(a.scheduledDate ?? "")
    );
  const changes = candidates.filter(
    (t) => baseline.has(t.id) !== selected.has(t.id)
  );
  const save = async () => {
    if (submitting.current || !changes.length) return;
    submitting.current = true;
    setBusy(true);
    const saved = new Set(baseline);
    let failed = 0;
    try {
      for (const task of changes) {
        try {
          await getApi().tasks.update(task.id, {
            activityId: selected.has(task.id) ? activity.id : null,
          });
          if (selected.has(task.id)) saved.add(task.id);
          else saved.delete(task.id);
        } catch {
          failed++;
        }
      }
      setBaseline(saved);
      await qc.invalidateQueries({ queryKey: taskKeys.all });
      toast({
        title: failed
          ? `Còn ${failed} việc chưa lưu được`
          : "Đã lưu liên kết hoạt động",
        description: failed
          ? "Các việc đã lưu được giữ lại. Bấm Lưu để thử lại phần còn lại."
          : "Chuỗi sẽ kiểm tra ngày lên lịch và ngày hoàn thành của các việc bạn chọn.",
        variant: failed ? "destructive" : "default",
      });
      if (!failed) onOpenChange(false);
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };
  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (!submitting.current) onOpenChange(value);
      }}
    >
      <DialogContent className="max-h-[85dvh] overflow-y-auto sm:rounded-2xl">
        <DialogHeader>
          <DialogTitle>Liên kết với “{activity.title}”</DialogTitle>
          <DialogDescription>
            Chọn những việc đã có thuộc hoạt động này. Trùng tên chỉ là gợi ý;
            app không tự liên kết. Bỏ chọn để gỡ liên kết.
          </DialogDescription>
        </DialogHeader>
        <Input
          aria-label="Tìm việc để liên kết"
          placeholder="Tìm theo tên hoặc ngày yyyy-mm-dd…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          disabled={busy}
        />
        <p className="text-xs text-muted-foreground">
          {matches.length} việc phù hợp · {changes.length} thay đổi đang chờ lưu
        </p>
        <div className="max-h-[42dvh] space-y-1 overflow-y-auto">
          {matches.slice(0, 100).map((task) => (
            <label
              key={task.id}
              className="flex cursor-pointer items-start gap-3 rounded-lg p-2 hover:bg-muted"
            >
              <input
                type="checkbox"
                className="mt-1 h-4 w-4 shrink-0 accent-primary"
                disabled={busy}
                checked={selected.has(task.id)}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setSelected((previous) => {
                    const next = new Set(previous);
                    if (checked) next.add(task.id);
                    else next.delete(task.id);
                    return next;
                  });
                }}
              />
              <span className="min-w-0">
                <span className="block break-words text-sm">{task.title}</span>
                <span className="text-xs text-muted-foreground">
                  {task.scheduledDate ?? "Chưa lên lịch"} ·{" "}
                  {task.completedAt ? "Đã hoàn thành" : "Chưa hoàn thành"}
                </span>
              </span>
            </label>
          ))}
          {!matches.length && (
            <p className="py-4 text-sm text-muted-foreground">
              Không có việc phù hợp. Xóa từ tìm kiếm để xem tất cả việc chưa
              liên kết.
            </p>
          )}
          {matches.length > 100 && (
            <p className="p-2 text-xs text-muted-foreground">
              Đang hiện 100 việc đầu. Tìm theo tên hoặc ngày để thu hẹp danh
              sách.
            </p>
          )}
        </div>
        <DialogFooter>
          <Button
            variant="ghost"
            onClick={() => onOpenChange(false)}
            disabled={busy}
          >
            Hủy
          </Button>
          <Button
            onClick={() => void save()}
            disabled={busy || !changes.length}
          >
            {busy ? "Đang lưu…" : `Lưu ${changes.length} thay đổi`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
