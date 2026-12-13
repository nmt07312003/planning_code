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
  task: "Công việc",
  streak: "Giữ chuỗi",
  roadmap: "Lộ trình",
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
          Mở công việc <ArrowUpRight className="h-3 w-3" />
        </Link>
      ) : (
        <span className="text-xs text-muted-foreground">
          Việc gốc không còn; nhật ký vẫn được giữ
        </span>
      );
    }
    if (entry.kind === "streak")
      return (
        <Link
          to="/app/streaks"
          className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
        >
          Mở Giữ chuỗi <ArrowUpRight className="h-3 w-3" />
        </Link>
      );
    return sources.ideas.some((idea) => idea.id === entry.sourceId) ? (
      <Link
        to="/app/ideas"
        search={{ board: entry.boardId, idea: entry.sourceId }}
        className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
      >
        Mở bước lộ trình <ArrowUpRight className="h-3 w-3" />
      </Link>
    ) : (
      <span className="text-xs text-muted-foreground">
        Bước gốc không còn; nhật ký vẫn được giữ
      </span>
    );
  };
  return (
    <div className="h-full min-w-0 overflow-y-auto">
      <div className="mx-auto w-full max-w-5xl px-4 py-5 sm:px-6">
        <div className="flex items-start gap-3">
          <ClipboardPenLine className="mt-1 h-6 w-6 shrink-0 text-primary" />
          <div>
            <h1 className="text-xl font-semibold">Nhìn lại & giải trình</h1>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">
              Ngày đã qua mà việc chưa xong, chuỗi chưa đạt hoặc bước lộ trình
              bị trễ sẽ được gom tại đây. Ghi lý do và chọn cách làm tiếp.
            </p>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2">
          {[
            ["Cần giải trình", pending.length],
            ["Đã giải trình", reviewed.length],
            ["Tổng trong khoảng", active.length],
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
            Ngày xem
            <Input
              aria-label="Ngày giải trình"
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
            30 ngày gần nhất
          </Button>
          <select
            aria-label="Nguồn cần giải trình"
            value={search.kind ?? ""}
            onChange={(e) =>
              updateFilter({
                kind: (e.target.value || undefined) as ReviewKind | undefined,
              })
            }
            className="h-9 max-w-full rounded-lg border border-border bg-card px-2 text-sm"
          >
            <option value="">Tất cả nguồn</option>
            <option value="task">Công việc</option>
            <option value="streak">Giữ chuỗi</option>
            <option value="roadmap">Lộ trình</option>
          </select>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          {pretty(sources.from)} – {pretty(sources.to)} · Chốt sau 00:00 theo
          múi giờ {sources.timeZone}. Lộ trình chỉ được tính khi bạn đặt ngày dự
          kiến.
        </p>
        <div
          role="group"
          aria-label="Trạng thái giải trình"
          className="mt-4 flex flex-wrap gap-1 rounded-xl bg-muted/60 p-1"
        >
          {[
            ["pending", "Chưa giải trình"],
            ["reviewed", "Đã giải trình"],
            ["all", "Tất cả"],
            ["deleted", "Đã xóa"],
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
            Chưa tải đủ công việc/lộ trình. Nhật ký đã lưu vẫn được giữ.
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                attempted.current = "";
                void sources.retry();
              }}
            >
              Thử lại
            </Button>
          </div>
        )}
        {sources.isPending ? (
          <p
            role="status"
            className="py-8 text-center text-sm text-muted-foreground"
          >
            Đang đối chiếu các ngày…
          </p>
        ) : days.length === 0 ? (
          <div className="mt-4 flex flex-col items-center gap-3 rounded-2xl border border-dashed border-border p-8 text-center">
            <Sticker name="notebook" size={56} />
            <h2 className="text-base font-semibold">
              {search.date && search.date >= sources.today
                ? "Ngày này chưa kết thúc"
                : status === "reviewed"
                  ? "Chưa có giải trình đã lưu trong khoảng này"
                  : "Không có mục cần giải trình trong khoảng này"}
            </h2>
            <p className="max-w-md text-sm text-muted-foreground">
              Việc hôm nay và ngày tương lai chưa bị tính trễ. Khi cần, hãy chọn
              một ngày đã qua hoặc đặt ngày dự kiến trong chi tiết bước Lộ
              trình.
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
                        · {items.length} mục
                      </span>
                    </h2>
                    {unreviewed.length > 1 && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={isSaving}
                        onClick={() => open(unreviewed)}
                      >
                        <ListChecks className="h-3.5 w-3.5" /> Giải trình{" "}
                        {unreviewed.length} mục của ngày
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
                                  ? "Đã khôi phục chuỗi"
                                  : isReviewed(entry)
                                    ? "Đã giải trình"
                                    : "Cần ghi lý do"}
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
                              aria-label={`Khôi phục mục ${entry.title}`}
                              onClick={() => {
                                void restoreEntry(entry).catch(() => {});
                              }}
                            >
                              <Undo2 className="h-3.5 w-3.5" />
                              Khôi phục mục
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
                                {isReviewed(entry) ? "Sửa" : "Giải trình"}
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                disabled={isSaving}
                                aria-label={`Xóa mục giải trình ${entry.title} ngày ${pretty(entry.date)}`}
                                title="Xóa mục giải trình"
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
                              <strong>Lý do: </strong>
                              {entry.reason}
                            </p>
                            {entry.nextStep && (
                              <p className="whitespace-pre-wrap break-words">
                                <strong>Làm tiếp: </strong>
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
          Giải trình không tự đánh dấu công việc hoàn thành. Bạn có thể chọn
          khôi phục chuỗi sau khi ghi lý do. Các mục đã ghi nhận được giữ khi
          bạn chuyển ngày hay xóa việc gốc.
        </p>
        <Dialog
          open={!!deleting}
          onOpenChange={(open) => {
            if (!open && !isSaving) setDeleting(null);
          }}
        >
          <DialogContent className="sm:rounded-2xl">
            <DialogHeader>
              <DialogTitle>Xóa mục giải trình “{deleting?.title}”?</DialogTitle>
              <DialogDescription>
                Mục này chuyển sang Đã xóa và không tự xuất hiện lại. Công việc,
                kết quả hoàn thành và ngày khôi phục chuỗi vẫn được giữ. Bạn có
                thể khôi phục mục bất cứ lúc nào.
              </DialogDescription>
            </DialogHeader>
            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                disabled={isSaving}
                onClick={() => setDeleting(null)}
              >
                Hủy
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
                        title: "Đã xóa mục giải trình",
                        action: (
                          <ToastAction
                            altText="Hoàn tác xóa giải trình"
                            onClick={() => {
                              void restoreEntry(item).catch(() => {});
                            }}
                          >
                            Hoàn tác
                          </ToastAction>
                        ),
                      });
                    })
                    .catch(() => {});
                }}
              >
                Xóa mục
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
                  ? `Giải trình ${editing.length} mục`
                  : "Giải trình công việc"}
              </DialogTitle>
              <DialogDescription>
                {editing.length === 1
                  ? editing[0]?.title
                  : `Áp dụng cùng lý do cho các mục đã chọn ngày ${editing[0] ? pretty(editing[0].date) : ""}.`}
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
                    title: "Đã lưu giải trình",
                    description: "Lý do đã được ghi vào lịch sử của ngày này.",
                  });
                } catch {}
              }}
            >
              <label className="block text-sm font-medium">
                Vì sao chưa làm được?{" "}
                <span className="text-destructive">*</span>
                <textarea
                  autoFocus
                  required
                  maxLength={1000}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  disabled={isSaving}
                  rows={4}
                  placeholder="vd: Bị ốm, ước lượng chưa sát, có việc gia đình…"
                  className="mt-2 w-full resize-y rounded-xl border border-border bg-background p-3 text-sm outline-none focus:border-primary"
                />
              </label>
              <label className="block text-sm font-medium">
                Bạn muốn làm tiếp thế nào?
                <textarea
                  maxLength={1000}
                  value={nextStep}
                  onChange={(e) => setNextStep(e.target.value)}
                  disabled={isSaving}
                  rows={3}
                  placeholder="vd: Chia nhỏ việc và lên kế hoạch lại cho ngày mai"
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
                    <strong>Khôi phục chuỗi cho ngày này</strong>
                    <span className="mt-1 block text-xs text-muted-foreground">
                      Cần ghi lý do. Ngày khôi phục có dấu riêng; công việc
                      không tự hoàn thành. Bỏ chọn khi sửa để gỡ ngày khôi phục.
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
                  Để sau
                </Button>
                <Button type="submit" disabled={!reason.trim() || isSaving}>
                  <CheckCircle2 className="h-4 w-4" />
                  {isSaving ? "Đang lưu…" : "Lưu giải trình"}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
}
