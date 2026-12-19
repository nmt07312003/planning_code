import * as React from "react";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import {
  ClipboardPenLine,
  CheckCircle2,
  ArrowUpRight,
  Pencil,
  ListChecks,
  Trash2,
  Undo2,
} from "lucide-react";
import type { ReviewEntry, ReviewKind } from "@open-sunsama/types";
import {
  Button,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  Input,
  ToastAction,
} from "@/components/ui";
import { Sticker } from "@/components/stickers";
import { useReviewJournal, useReviewSources } from "@/hooks/useReviewJournal";
import {
  captureReviews,
  explainReviews,
  isReviewed,
  reviewKey,
  setReviewDeleted,
} from "@/lib/review-journal";
import { shiftDay } from "@/lib/planning-streak";
import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

const labels: Record<ReviewKind, string> = {
  task: "Tasks",
  streak: "Streaks",
  roadmap: "Roadmap",
};
const pretty = (date: string) => date.split("-").reverse().join("/");
export default function ReviewPage() {
  const search = useSearch({ from: "/app/review" });
  const navigate = useNavigate();
  const sources = useReviewSources(search.date);
  const { journal, save, isSaving } = useReviewJournal();
  const [editing, setEditing] = React.useState<ReviewEntry[]>([]);
  const [deleting, setDeleting] = React.useState<ReviewEntry | null>(null);
  const restoreEntry = (entry: ReviewEntry) =>
    save((current) => setReviewDeleted(current, [entry]));
  const [reason, setReason] = React.useState("");
  const [nextStep, setNextStep] = React.useState("");
  const [restoreStreaks, setRestoreStreaks] = React.useState(false);
  const attempted = React.useRef("");
  const opened = React.useRef("");
  const entries = React.useMemo(() => {
    const all = new Map(
      journal.entries.map((entry) => [reviewKey(entry), entry])
    );
    for (const entry of sources.candidates)
      if (!all.has(reviewKey(entry))) all.set(reviewKey(entry), entry);
    return [...all.values()]
      .filter(
        (entry) =>
          entry.date >= sources.from &&
          entry.date <= sources.to &&
          entry.date < sources.today
      )
      .sort(
        (a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title)
      );
  }, [
    journal.entries,
    sources.candidates,
    sources.from,
    sources.to,
    sources.today,
  ]);
  const missing = sources.candidates.filter(
    (candidate) =>
      !journal.entries.some(
        (entry) => reviewKey(entry) === reviewKey(candidate)
      )
  );
  const signature = missing.map(reviewKey).sort().join("|");
  React.useEffect(() => {
    if (
      sources.isPending ||
      sources.isError ||
      !signature ||
      isSaving ||
      attempted.current === signature
    )
      return;
    attempted.current = signature;
    void save((current) => captureReviews(current, missing)).catch(() => {});
  }, [signature, sources.isPending, sources.isError, isSaving, save]);
  const open = (items: ReviewEntry[]) => {
    setRestoreStreaks(items.some((item) => !!item.streakRestoredAt));
    setEditing(items);
    setReason(items.length === 1 ? (items[0]?.reason ?? "") : "");
    setNextStep(items.length === 1 ? (items[0]?.nextStep ?? "") : "");
  };
  React.useEffect(() => {
    if (!search.item) {
      opened.current = "";
      return;
    }
    const entry = entries.find((item) => reviewKey(item) === search.item);
    if (entry && !entry.deletedAt && opened.current !== search.item) {
      opened.current = search.item;
      open([entry]);
    }
  }, [search.item, entries]);
  const active = entries.filter((entry) => !entry.deletedAt);
  const pending = active.filter((entry) => !isReviewed(entry));
  const reviewed = active.filter(isReviewed);
  const status = search.status ?? "pending";
  const visible = entries.filter(
    (entry) =>
      (!search.kind || entry.kind === search.kind) &&
      (status === "deleted"
        ? !!entry.deletedAt
        : !entry.deletedAt &&
          (status === "all" ||
            (status === "reviewed" ? isReviewed(entry) : !isReviewed(entry))))
  );
  const days = [...new Set(visible.map((entry) => entry.date))];
  const updateFilter = (next: Partial<typeof search>) =>
    void navigate({
      to: "/app/review",
      search: { ...search, ...next, item: undefined },
    });
  const sourceLink = (entry: ReviewEntry) => {
    if (entry.kind === "task") {
      const task = sources.tasks.find((task) => task.id === entry.sourceId);
      return task ? (
        <Link
          to="/app/board"
          search={{
            date: task.scheduledDate ?? entry.date,
            view: "day",
            q: task.title,
          }}
          className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
        >
          Open task <ArrowUpRight className="h-3 w-3" />
        </Link>
      ) : (
        <span className="text-xs text-muted-foreground">
          The original task was deleted. Your review is still saved.
        </span>
      );
    }
    if (entry.kind === "streak")
      return (
        <Link
          to="/app/streaks"
          className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
        >
          Open Streaks <ArrowUpRight className="h-3 w-3" />
        </Link>
      );
    return sources.ideas.some((idea) => idea.id === entry.sourceId) ? (
      <Link
        to="/app/ideas"
        search={{ board: entry.boardId, idea: entry.sourceId }}
        className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
      >
        Open roadmap step <ArrowUpRight className="h-3 w-3" />
      </Link>
    ) : (
      <span className="text-xs text-muted-foreground">
        The original step was deleted. Your review is still saved.
      </span>
    );
  };
  return (
    <div className="h-full min-w-0 overflow-y-auto">
      <div className="mx-auto w-full max-w-5xl px-4 py-5 sm:px-6">
        <div className="flex items-start gap-3">
          <ClipboardPenLine className="mt-1 h-6 w-6 shrink-0 text-primary" />
          <div>
            <h1 className="text-xl font-semibold">Daily review</h1>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">
              Review unfinished tasks, missed streak targets and overdue roadmap steps after each day ends. Record what happened and choose your next step.
            </p>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2">
          {[
            ["Needs review", pending.length],
            ["Reviewed", reviewed.length],
            ["Total for period", active.length],
          ].map(([label, value]) => (
            <div
              key={label}
              className="min-w-0 rounded-xl border border-border/60 bg-card p-3"
            >
              <p className="text-xs text-muted-foreground">{label}</p>
              <strong className="mt-1 block text-xl text-primary">
                {value}
              </strong>
            </div>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <label className="flex max-w-full items-center gap-2 text-xs text-muted-foreground">
            View date
            <Input
              aria-label="Review date"
              type="date"
              value={search.date ?? ""}
              max={shiftDay(sources.today, -1)}
              onChange={(e) =>
                updateFilter({ date: e.target.value || undefined })
              }
              className="h-9 w-auto min-w-0"
            />
          </label>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => updateFilter({ date: undefined })}
          >
            Last 30 days
          </Button>
          <select
            aria-label="Review source"
            value={search.kind ?? ""}
            onChange={(e) =>
              updateFilter({
                kind: (e.target.value || undefined) as ReviewKind | undefined,
              })
            }
            className="h-9 max-w-full rounded-lg border border-border bg-card px-2 text-sm"
          >
            <option value="">All sources</option>
            <option value="task">Tasks</option>
            <option value="streak">Streaks</option>
            <option value="roadmap">Roadmap</option>
          </select>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          {pretty(sources.from)} – {pretty(sources.to)} · Days close at midnight in {sources.timeZone}. Only roadmap steps with a target date are included.
        </p>
        <div
          role="group"
          aria-label="Review status"
          className="mt-4 flex flex-wrap gap-1 rounded-xl bg-muted/60 p-1"
        >
          {[
            ["pending", "Pending"],
            ["reviewed", "Reviewed"],
            ["all", "All"],
            ["deleted", "Deleted"],
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={status === id}
              onClick={() =>
                updateFilter({
                  status: id as "pending" | "reviewed" | "all" | "deleted",
                })
              }
              className={cn(
                "min-h-9 rounded-lg px-3 text-sm",
                status === id
                  ? "bg-card font-medium text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {label}
            </button>
          ))}
        </div>
        {sources.isError && (
          <div
            role="alert"
            className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-destructive/10 p-3 text-sm"
          >
            Some tasks or roadmap steps could not be loaded. Your saved reviews are intact.
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                attempted.current = "";
                void sources.retry();
              }}
            >
              Try again
            </Button>
          </div>
        )}
        {sources.isPending ? (
          <p
            role="status"
            className="py-8 text-center text-sm text-muted-foreground"
          >
            Checking past dates…
          </p>
        ) : days.length === 0 ? (
          <div className="mt-4 flex flex-col items-center gap-3 rounded-2xl border border-dashed border-border p-8 text-center">
            <Sticker name="notebook" size={56} />
            <h2 className="text-base font-semibold">
              {search.date && search.date >= sources.today
                ? "This day hasn’t ended yet"
                : status === "reviewed"
                  ? "No saved reviews for this period"
                  : "Nothing to review for this period"}
            </h2>
            <p className="max-w-md text-sm text-muted-foreground">
              Today’s and future tasks are still on time. Choose a past date or set a target date for a roadmap step.
            </p>
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            {days.map((day) => {
              const items = visible.filter((entry) => entry.date === day);
              const unreviewed = items.filter(
                (entry) => !entry.deletedAt && !isReviewed(entry)
              );
              return (
                <section
                  key={day}
                  className="min-w-0 rounded-2xl border border-border/60 bg-card p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/50 pb-3">
                    <h2 className="text-sm font-semibold">
                      {pretty(day)}{" "}
                      <span className="ml-1 font-normal text-muted-foreground">
                        · {items.length} {items.length === 1 ? "item" : "items"}
                      </span>
                    </h2>
                    {unreviewed.length > 1 && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={isSaving}
                        onClick={() => open(unreviewed)}
                      >
                        <ListChecks className="h-3.5 w-3.5" /> Review{" "}
                        {unreviewed.length} items for this day
                      </Button>
                    )}
                  </div>
                  <div className="divide-y divide-border/50">
                    {items.map((entry) => (
                      <article key={reviewKey(entry)} className="py-4">
                        <div className="flex flex-wrap items-start gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="mb-1 flex flex-wrap items-center gap-2 text-[11px]">
                              <span className="rounded bg-primary/10 px-2 py-0.5 text-primary">
                                {labels[entry.kind]}
                              </span>
                              <span
                                className={
                                  isReviewed(entry)
                                    ? "text-emerald-600 dark:text-emerald-400"
                                    : "text-amber-600 dark:text-amber-400"
                                }
                              >
                                {entry.streakRestoredAt
                                  ? "Streak restored"
                                  : isReviewed(entry)
                                    ? "Reviewed"
                                    : "Reason required"}
                              </span>
                            </div>
                            <h3 className="break-words text-sm font-semibold">
                              {entry.title}
                            </h3>
                            <p className="mt-1 text-xs text-muted-foreground">
                              {entry.context}
                            </p>
                          </div>
                          {entry.deletedAt ? (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={isSaving}
                              aria-label={`Restore entry ${entry.title}`}
                              onClick={() => {
                                void restoreEntry(entry).catch(() => {});
                              }}
                            >
                              <Undo2 className="h-3.5 w-3.5" />
                              Restore entry
                            </Button>
                          ) : (
                            <>
                              <Button
                                size="sm"
                                variant={
                                  isReviewed(entry) ? "ghost" : "default"
                                }
                                disabled={isSaving}
                                onClick={() => open([entry])}
                              >
                                {isReviewed(entry) ? (
                                  <Pencil className="h-3.5 w-3.5" />
                                ) : (
                                  <ClipboardPenLine className="h-3.5 w-3.5" />
                                )}
                                {isReviewed(entry) ? "Edit" : "Review"}
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                disabled={isSaving}
                                aria-label={`Delete review ${entry.title} on ${pretty(entry.date)}`}
                                title="Delete review"
                                className="text-muted-foreground hover:text-destructive"
                                onClick={() => setDeleting(entry)}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </>
                          )}
                        </div>
                        {isReviewed(entry) && (
                          <div className="mt-3 space-y-2 rounded-xl bg-muted/50 p-3 text-sm">
                            <p className="whitespace-pre-wrap break-words">
                              <strong>Reason: </strong>
                              {entry.reason}
                            </p>
                            {entry.nextStep && (
                              <p className="whitespace-pre-wrap break-words">
                                <strong>Next step: </strong>
                                {entry.nextStep}
                              </p>
                            )}
                          </div>
                        )}
                        <div className="mt-3">{sourceLink(entry)}</div>
                      </article>
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        )}
        <p className="mt-4 text-xs leading-5 text-muted-foreground">
          Reviews leave task completion unchanged. After recording a reason, you can restore a streak. Reviews stay in your history even if you reschedule or delete the original task.
        </p>
        <Dialog
          open={!!deleting}
          onOpenChange={(open) => {
            if (!open && !isSaving) setDeleting(null);
          }}
        >
          <DialogContent className="sm:rounded-2xl">
            <DialogHeader>
              <DialogTitle>Delete review for “{deleting?.title}”?</DialogTitle>
              <DialogDescription>
                This entry will stay in Deleted until you restore it. Tasks, completion records and restored streak days are kept.
              </DialogDescription>
            </DialogHeader>
            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                disabled={isSaving}
                onClick={() => setDeleting(null)}
              >
                Cancel
              </Button>
              <Button
                variant="destructive"
                disabled={isSaving}
                onClick={() => {
                  if (!deleting || isSaving) return;
                  const item = deleting;
                  void save((current) =>
                    setReviewDeleted(current, [item], new Date().toISOString())
                  )
                    .then(() => {
                      setDeleting(null);
                      toast({
                        title: "Review deleted",
                        action: (
                          <ToastAction
                            altText="Undo review deletion"
                            onClick={() => {
                              void restoreEntry(item).catch(() => {});
                            }}
                          >
                            Undo
                          </ToastAction>
                        ),
                      });
                    })
                    .catch(() => {});
                }}
              >
                Delete entry
              </Button>
            </div>
          </DialogContent>
        </Dialog>
        <Dialog
          open={editing.length > 0}
          onOpenChange={(open) => {
            if (!open && !isSaving) setEditing([]);
          }}
        >
          <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>
                {editing.length > 1
                  ? `Review ${editing.length} items`
                  : "Review task"}
              </DialogTitle>
              <DialogDescription>
                {editing.length === 1
                  ? editing[0]?.title
                  : `Use the same reason for the selected items on ${editing[0] ? pretty(editing[0].date) : ""}.`}
              </DialogDescription>
            </DialogHeader>
            <form
              className="space-y-4"
              onSubmit={async (e) => {
                e.preventDefault();
                if (!reason.trim() || isSaving) return;
                try {
                  await save((current) =>
                    explainReviews(
                      current,
                      editing,
                      reason,
                      nextStep,
                      new Date().toISOString(),
                      restoreStreaks
                    )
                  );
                  setEditing([]);
                  toast({
                    title: "Review saved",
                    description: "Reason saved in this day’s history.",
                  });
                } catch {}
              }}
            >
              <label className="block text-sm font-medium">
                What got in the way?{" "}
                <span className="text-destructive">*</span>
                <textarea
                  autoFocus
                  required
                  maxLength={1000}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  disabled={isSaving}
                  rows={4}
                  placeholder="e.g. Illness, an underestimated task or a family commitment"
                  className="mt-2 w-full resize-y rounded-xl border border-border bg-background p-3 text-sm outline-none focus:border-primary"
                />
              </label>
              <label className="block text-sm font-medium">
                What’s your next step?
                <textarea
                  maxLength={1000}
                  value={nextStep}
                  onChange={(e) => setNextStep(e.target.value)}
                  disabled={isSaving}
                  rows={3}
                  placeholder="e.g. Split the task into smaller steps and reschedule it for tomorrow"
                  className="mt-2 w-full resize-y rounded-xl border border-border bg-background p-3 text-sm outline-none focus:border-primary"
                />
              </label>
              {editing.some((item) => item.kind === "streak") && (
                <label className="flex items-start gap-3 rounded-xl bg-pastel-sky/40 p-3 text-sm">
                  <input
                    type="checkbox"
                    checked={restoreStreaks}
                    onChange={(e) => setRestoreStreaks(e.target.checked)}
                    disabled={isSaving}
                    className="mt-1 h-4 w-4 shrink-0 accent-primary"
                  />
                  <span>
                    <strong>Restore streak for this day</strong>
                    <span className="mt-1 block text-xs text-muted-foreground">
                      Enter a reason to restore the streak. Restored days have a separate marker. Tasks stay incomplete. Clear this option when editing to undo the restoration.
                    </span>
                  </span>
                </label>
              )}
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  disabled={isSaving}
                  onClick={() => setEditing([])}
                >
                  Later
                </Button>
                <Button type="submit" disabled={!reason.trim() || isSaving}>
                  <CheckCircle2 className="h-4 w-4" />
                  {isSaving ? "Saving…" : "Save review"}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
}
