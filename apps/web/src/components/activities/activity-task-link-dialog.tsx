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
          ? `Unable to save changes to ${failed} ${failed === 1 ? "task" : "tasks"}`
          : "Activity links saved",
        description: failed
          ? "Your saved changes are safe. Select Save to retry the rest."
          : "Streaks use the scheduled and completion dates of the tasks you select.",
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
          <DialogTitle>Link to “{activity.title}”</DialogTitle>
          <DialogDescription>
            Select existing tasks for this activity. Matching names are suggestions only. Deselect a task to unlink it.
          </DialogDescription>
        </DialogHeader>
        <Input
          aria-label="Find tasks to link"
          placeholder="Search by name or date (YYYY-MM-DD)…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          disabled={busy}
        />
        <p className="text-xs text-muted-foreground">
          {matches.length} matching tasks · {changes.length} unsaved changes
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
                  {task.scheduledDate ?? "Unscheduled"} ·{" "}
                  {task.completedAt ? "Completed" : "Incomplete"}
                </span>
              </span>
            </label>
          ))}
          {!matches.length && (
            <p className="py-4 text-sm text-muted-foreground">
              No matches. Clear your search to see all unlinked tasks.
            </p>
          )}
          {matches.length > 100 && (
            <p className="p-2 text-xs text-muted-foreground">
              Showing the first 100 tasks. Search by name or date to narrow the results.
            </p>
          )}
        </div>
        <DialogFooter>
          <Button
            variant="ghost"
            onClick={() => onOpenChange(false)}
            disabled={busy}
          >
            Cancel
          </Button>
          <Button
            onClick={() => void save()}
            disabled={busy || !changes.length}
          >
            {busy ? "Saving…" : `Save ${changes.length} changes`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
