import * as React from "react";
import { format, parseISO } from "date-fns";
import { vi } from "date-fns/locale";
import { Link } from "@tanstack/react-router";
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Flame,
  Link2,
  Minus,
  Trophy,
  RotateCcw,
  Trash2,
  Plus,
} from "lucide-react";
import type { LibraryActivity } from "@open-sunsama/types";
import { ActivityIcon } from "@/components/activities/activity-icons";
import { ActivityTaskLinkDialog } from "@/components/activities/activity-task-link-dialog";
import { Sticker } from "@/components/stickers";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  ToastAction,
} from "@/components/ui";
import {
  usePlanningStreak,
  type StreakSummary,
} from "@/hooks/usePlanningStreak";
import type { ActivityDayStatus } from "@/lib/activity-streak";
import { calendarDay, shiftDay } from "@/lib/planning-streak";
import { cn } from "@/lib/utils";
import { useActivityLibrary } from "@/hooks/useActivityLibrary";
import { useStreakGroups } from "@/hooks/useStreakGroups";
import { toast } from "@/hooks/use-toast";
import type { StreakContinuation } from "@/lib/streak-continuation";

const ActivityScheduleDialog = React.lazy(() =>
  import("@/components/activities/activity-schedule-dialog").then((m) => ({
    default: m.ActivityScheduleDialog,
  }))
);
const states: Record<
  ActivityDayStatus,
  { label: string; color: string; icon: typeof Check }
> = {
  restored: {
    label: "Đã khôi phục bằng giải trình",
    color: "bg-pastel-sky text-pastel-sky-fg",
    icon: RotateCcw,
  },
  partial: {
    label: "Đã làm một phần · chưa đủ mục tiêu",
    color: "bg-pastel-violet text-pastel-violet-fg",
    icon: Clock3,
  },
  rest: {
    label: "Nghỉ theo lịch · chuỗi được giữ",
    color: "bg-muted/50 text-muted-foreground",
    icon: Minus,
  },
  done: {
    label: "Đã nối chuỗi",
    color: "bg-pastel-mint text-pastel-mint-fg",
    icon: Check,
  },
  pending: {
    label: "Đã lên lịch · chờ hoàn thành",
    color: "bg-pastel-violet text-pastel-violet-fg",
    icon: Clock3,
  },
  missed: {
    label: "Chưa hoàn thành trong ngày",
    color: "bg-pastel-peach text-pastel-peach-fg",
    icon: Clock3,
  },
  "other-day": {
    label: "Hoàn thành khác ngày · chưa được cộng",
    color: "bg-pastel-peach text-pastel-peach-fg",
    icon: Clock3,
  },
  empty: {
    label: "Chưa lên lịch",
    color: "bg-muted text-muted-foreground",
    icon: Minus,
  },
  future: {
    label: "Đã lên lịch · ngày sắp tới",
    color: "bg-pastel-sky text-pastel-sky-fg",
    icon: CalendarDays,
  },
};

export function PlanningStreakCard({ compact = false }: { compact?: boolean }) {
  const streak = usePlanningStreak();
  const library = useActivityLibrary();
  const groups = useStreakGroups();
  const [removing, setRemoving] = React.useState<StreakSummary | null>(null);
  const [continuation, setContinuation] = React.useState<
    StreakContinuation | undefined
  >();
  const changing = library.isSaving || groups.saving;
  const continueActivity = (
    activity: LibraryActivity,
    summary: StreakSummary
  ) => {
    setContinuation({
      today: streak.today,
      plannedDays: summary.plannedDays,
      weekdays: summary.group?.weekdays,
    });
    setSchedule(activity);
  };
  const track = async (summary: StreakSummary, enabled: boolean) => {
    if (summary.group) await groups.toggle(summary.group.id, enabled);
    else await library.update(summary.activity.id, { streakEnabled: enabled });
  };
  const [offset, setOffset] = React.useState(0);
  const [detail, setDetail] = React.useState<{
    activityId: string;
    date: string;
  } | null>(null);
  const [schedule, setSchedule] = React.useState<LibraryActivity | null>(null);
  const [linking, setLinking] = React.useState<LibraryActivity | null>(null);
  const [choosing, setChoosing] = React.useState<{
    summary: StreakSummary;
    action: "schedule" | "link" | "continue";
  } | null>(null);
  const week = Array.from({ length: 7 }, (_, i) =>
    shiftDay(streak.today, offset + i - 6)
  );
  const selected = streak.summaries.find(
    (s) => s.activity.id === detail?.activityId
  );
  const dayTasks = detail
    ? streak.tasks.filter(
        (t) =>
          !!t.activityId &&
          !!selected?.activityIds.includes(t.activityId) &&
          t.scheduledDate === detail.date
      )
    : [];
  return (
    <section
      aria-label="Giữ chuỗi theo hoạt động"
      className="mt-5 rounded-2xl border border-border/60 bg-card p-4 sm:p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <span className="grid h-8 w-8 place-items-center rounded-xl bg-pastel-peach text-pastel-peach-fg">
              <Flame className="h-5 w-5" />
            </span>
            Giữ chuỗi
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Giữ chuỗi riêng hoặc gộp nhiều việc vào một nhóm thói quen.
          </p>
        </div>
        <Sticker
          name="workhard"
          size={compact ? 48 : 64}
          tilt={-5}
          className="hidden sm:block"
        />
      </div>
      {streak.isPending ? (
        <p role="status" className="mt-4 text-sm text-muted-foreground">
          Đang kiểm tra các ngày…
        </p>
      ) : streak.isError ? (
        <p role="alert" className="mt-4 text-sm">
          Chưa tải được chuỗi.{" "}
          <button
            className="text-primary underline"
            onClick={() => void streak.retry()}
          >
            Thử lại
          </button>
        </p>
      ) : !streak.summaries.length ? (
        <div className="mt-4 rounded-xl bg-muted/50 p-4">
          <p className="text-sm font-medium">
            Chọn một điều nhỏ để giữ lửa nhé 🌱
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            Tạo nhóm như “Học tiếng Anh”, chọn Reading và Listening để tính
            chung. Hoặc bật chuỗi riêng cho một việc trong Thư viện.
          </p>
          <Link
            to="/app/streaks"
            hash="nhom-chuoi"
            className="mt-3 inline-flex min-h-9 items-center rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground"
          >
            Tạo nhóm chuỗi
          </Link>
        </div>
      ) : (
        <>
          {!compact && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-3">
              <span className="text-xs text-muted-foreground">
                {format(parseISO(week[0]!), "d/M/yyyy")} –{" "}
                {format(parseISO(week[6]!), "d/M/yyyy")}
              </span>
              <div className="flex items-center gap-1">
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="7 ngày trước"
                  onClick={() => setOffset((o) => o - 7)}
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setOffset(0)}>
                  Hôm nay
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="7 ngày sau"
                  onClick={() => setOffset((o) => o + 7)}
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
          <div className={cn("mt-4 grid gap-4", !compact && "xl:grid-cols-2")}>
            {(compact ? streak.summaries.slice(0, 3) : streak.summaries).map(
              (s) => {
                const state = states[s.todayStatus];
                return (
                  <article
                    key={s.activity.id}
                    className={cn(
                      "min-w-0",
                      !compact &&
                        "rounded-xl border border-border/60 p-3 sm:p-4"
                    )}
                  >
                    <div className="flex items-center gap-3">
                      <ActivityIcon
                        name={s.activity.icon}
                        color={s.activity.color}
                        size="lg"
                      />
                      <div className="min-w-0 flex-1">
                        <h3 className="break-words text-sm font-semibold">
                          {s.activity.title}
                        </h3>
                        {s.group && (
                          <p className="mt-1 text-[11px] leading-4 text-muted-foreground">
                            Nhóm ·{" "}
                            {streak.activities
                              .filter((activity) =>
                                s.activityIds.includes(activity.id)
                              )
                              .map((activity) => activity.title)
                              .join(", ") || "Các việc cũ đã liên kết"}
                          </p>
                        )}
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          Hôm nay: {state.label}
                        </p>
                        {s.group && s.progressForDay(streak.today).required && (
                          <p className="mt-1 text-xs text-primary">
                            {Math.min(
                              s.progressForDay(streak.today).completed,
                              s.group.dailyTarget
                            )}
                            /{s.group.dailyTarget} việc · mỗi ngày tối đa 1 mốc
                            chuỗi
                          </p>
                        )}
                      </div>
                      <span className="shrink-0 text-lg font-semibold tabular-nums">
                        {s.current}
                        <span className="ml-1 text-xs font-normal text-muted-foreground">
                          ngày
                        </span>
                      </span>
                      {!compact && (
                        <button
                          type="button"
                          aria-label={`Xóa chuỗi ${s.activity.title}`}
                          title="Xóa chuỗi khỏi theo dõi"
                          disabled={changing}
                          onClick={() => setRemoving(s)}
                          className="rounded-lg p-2 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                    {!compact && (
                      <>
                        <div className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground">
                          <Trophy className="h-3.5 w-3.5" />
                          Kỷ lục {s.longest} ngày · Tổng {s.dates.length} ngày
                          đạt
                        </div>
                        <div
                          aria-label={`Lịch chuỗi của ${s.activity.title}`}
                          className="mt-3 grid grid-cols-7 gap-1"
                        >
                          {week.map((date) => {
                            const status = states[s.statusForDay(date)];
                            const Icon = status.icon;
                            const label = `${format(parseISO(date), "EEEE, d/M/yyyy", { locale: vi })}: ${status.label}`;
                            return (
                              <button
                                key={date}
                                type="button"
                                aria-label={label}
                                title={label}
                                onClick={() =>
                                  setDetail({ activityId: s.activity.id, date })
                                }
                                className={cn(
                                  "flex min-h-20 min-w-0 flex-col items-center gap-1 rounded-lg py-2 text-xs hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                                  date === streak.today &&
                                    "ring-1 ring-inset ring-primary/40"
                                )}
                              >
                                <span className="text-muted-foreground">
                                  {format(parseISO(date), "EEEEE", {
                                    locale: vi,
                                  })}
                                </span>
                                <span
                                  className={cn(
                                    "grid h-7 w-7 place-items-center rounded-full",
                                    status.color
                                  )}
                                >
                                  <Icon
                                    aria-hidden="true"
                                    className="h-4 w-4"
                                  />
                                </span>
                                <span className="tabular-nums">
                                  {format(parseISO(date), "d/M")}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                        <div className="mt-3 flex flex-wrap gap-2 border-t border-border/60 pt-3">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              s.group
                                ? setChoosing({
                                    summary: s,
                                    action: "schedule",
                                  })
                                : setSchedule(s.activity)
                            }
                          >
                            <CalendarDays className="mr-1.5 h-3.5 w-3.5" />
                            Lên lịch
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              s.group
                                ? setChoosing({
                                    summary: s,
                                    action: "continue",
                                  })
                                : continueActivity(s.activity, s)
                            }
                          >
                            <Plus className="mr-1.5 h-3.5 w-3.5" />
                            Duy trì tiếp
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              s.group
                                ? setChoosing({ summary: s, action: "link" })
                                : setLinking(s.activity)
                            }
                          >
                            <Link2 className="mr-1.5 h-3.5 w-3.5" />
                            Liên kết việc đã có
                          </Button>
                        </div>
                      </>
                    )}
                  </article>
                );
              }
            )}
          </div>
          {!compact && (
            <p className="mt-4 text-xs leading-5 text-muted-foreground">
              Chạm từng ngày để xem những việc được tính. Nhóm mặc định chỉ cần
              hoàn thành 1 việc bất kỳ đã chọn; bạn có thể chỉnh mục tiêu. Việc
              phải được lên kế hoạch và hoàn thành cùng ngày, theo múi giờ{" "}
              {streak.timeZone}. Ngày nghỉ theo lịch không làm đứt chuỗi; ngày
              tương lai chưa được cộng.
            </p>
          )}
        </>
      )}
      <div className="mt-4 flex flex-wrap justify-between gap-3 border-t border-border/60 pt-3 text-sm">
        <Link
          to="/app/streaks"
          className="rounded py-1 font-medium text-primary hover:underline"
        >
          Xem tất cả chuỗi
        </Link>
        <Link
          to="/app/streaks"
          hash="nhom-chuoi"
          className="rounded py-1 text-muted-foreground hover:text-primary"
        >
          Quản lý nhóm chuỗi
        </Link>
      </div>
      <Dialog
        open={!!removing}
        onOpenChange={(open) => {
          if (!open && !changing) setRemoving(null);
        }}
      >
        <DialogContent className="sm:rounded-2xl">
          <DialogHeader>
            <DialogTitle>
              Xóa chuỗi “{removing?.activity.title}” khỏi theo dõi?
            </DialogTitle>
            <DialogDescription>
              Chuỗi sẽ được gỡ khỏi danh sách này. Công việc, thư viện và lịch
              sử đã đạt vẫn giữ nguyên. Bạn có thể bật lại trong Quản lý nhóm
              chuỗi hoặc Thư viện việc.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              disabled={changing}
              onClick={() => setRemoving(null)}
            >
              Hủy
            </Button>
            <Button
              variant="destructive"
              disabled={changing}
              onClick={() => {
                if (!removing || changing) return;
                const item = removing;
                void track(item, false)
                  .then(() => {
                    setRemoving(null);
                    toast({
                      title: "Đã gỡ chuỗi khỏi theo dõi",
                      action: (
                        <ToastAction
                          altText="Hoàn tác xóa chuỗi"
                          onClick={() => {
                            void track(item, true).catch(() => {});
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
              Xóa chuỗi
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      <Dialog
        open={!!detail}
        onOpenChange={(open) => {
          if (!open) setDetail(null);
        }}
      >
        <DialogContent className="max-h-[85dvh] overflow-y-auto sm:rounded-2xl">
          <DialogHeader>
            <DialogTitle>
              {selected?.activity.title} ·{" "}
              {detail && format(parseISO(detail.date), "d/M/yyyy")}
            </DialogTitle>
            <DialogDescription>
              {selected && detail
                ? states[selected.statusForDay(detail.date)].label
                : "Chi tiết ngày"}
            </DialogDescription>
          </DialogHeader>
          {selected && detail && (
            <p className="rounded-xl bg-primary/5 p-3 text-xs">
              {selected.progressForDay(detail.date).required
                ? `Đã hoàn thành ${selected.progressForDay(detail.date).completed}/${selected.progressForDay(detail.date).target} việc cần thiết trong ngày.`
                : "Đây là ngày nghỉ của nhóm. Chuỗi chỉ tính những ngày bạn chọn duy trì."}
            </p>
          )}
          {selected &&
            detail &&
            detail.date < streak.today &&
            selected.progressForDay(detail.date).required &&
            (selected.progressForDay(detail.date).completed <
              selected.progressForDay(detail.date).target ||
              selected.progressForDay(detail.date).restored) &&
            selected.plannedDays.some((date) => date <= detail.date) && (
              <Link
                to="/app/review"
                search={{
                  date: detail.date,
                  kind: "streak",
                  item: `streak:${selected.group ? `group:${selected.group.id}` : `activity:${selected.activity.id}`}:${detail.date}`,
                }}
                onClick={() => setDetail(null)}
                className="rounded-lg bg-primary/10 px-3 py-2 text-center text-sm font-medium text-primary"
              >
                {selected.progressForDay(detail.date).restored
                  ? "Xem giải trình & ngày khôi phục"
                  : "Giải trình & khôi phục chuỗi"}
              </Link>
            )}
          {selected &&
            detail &&
            selected.progressForDay(detail.date).restored && (
              <p className="text-xs text-muted-foreground">
                Chuỗi đã được khôi phục cho ngày này. Số việc hoàn thành vẫn giữ
                theo thực tế.
              </p>
            )}
          {!dayTasks.length ? (
            <p className="py-4 text-sm text-muted-foreground">
              Ngày này chưa có việc nào được liên kết với hoạt động.
            </p>
          ) : (
            <ul className="space-y-2">
              {dayTasks.map((task) => {
                const completedDay = task.completedAt
                  ? calendarDay(new Date(task.completedAt), streak.timeZone)
                  : null;
                return (
                  <li key={task.id} className="rounded-xl bg-muted/60 p-3">
                    <Link
                      to="/app/focus/$taskId"
                      params={{ taskId: task.id }}
                      className="break-words text-sm font-medium text-primary hover:underline"
                    >
                      {task.title}
                    </Link>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Đã lên lịch ·{" "}
                      {completedDay
                        ? `Hoàn thành ${format(parseISO(completedDay), "d/M/yyyy")}${completedDay === detail?.date && detail.date <= streak.today && selected?.progressForDay(detail.date).required ? " · được tính vào mục tiêu" : " · chưa được cộng"}`
                        : "Chưa hoàn thành"}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="text-xs leading-5 text-muted-foreground">
            Mở tên việc để làm và đánh dấu hoàn thành. Việc hoàn thành vào ngày
            khác không được cộng cho ngày này.
          </p>
        </DialogContent>
      </Dialog>
      <Dialog
        open={!!choosing}
        onOpenChange={(open) => {
          if (!open) setChoosing(null);
        }}
      >
        <DialogContent className="max-h-[85dvh] overflow-y-auto sm:rounded-2xl">
          <DialogHeader>
            <DialogTitle>
              Chọn việc cho “{choosing?.summary.activity.title}”
            </DialogTitle>
            <DialogDescription>
              Các việc trong nhóm đều góp vào cùng chuỗi. Chọn việc bạn muốn{" "}
              {choosing?.action === "continue"
                ? "duy trì tiếp chuỗi"
                : choosing?.action === "link"
                  ? "liên kết với việc đã có"
                  : "lên kế hoạch"}
              .
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            {streak.activities
              .filter((activity) =>
                choosing?.summary.activityIds.includes(activity.id)
              )
              .map((activity) => (
                <button
                  key={activity.id}
                  type="button"
                  onClick={() => {
                    if (choosing?.action === "link") setLinking(activity);
                    else if (choosing?.action === "continue")
                      continueActivity(activity, choosing.summary);
                    else setSchedule(activity);
                    setChoosing(null);
                  }}
                  className="flex min-h-12 w-full items-center gap-3 rounded-xl border p-3 text-left text-sm hover:bg-primary/5"
                >
                  <ActivityIcon name={activity.icon} color={activity.color} />
                  {activity.title}
                </button>
              ))}
          </div>
          {!streak.activities.some((activity) =>
            choosing?.summary.activityIds.includes(activity.id)
          ) && (
            <p className="text-sm text-muted-foreground">
              Nhóm này chỉ còn việc cũ. Chỉnh nhóm để chọn thêm việc đang có
              trong thư viện.
            </p>
          )}
        </DialogContent>
      </Dialog>
      {schedule && (
        <React.Suspense fallback={null}>
          <ActivityScheduleDialog
            activity={schedule}
            continuation={continuation}
            open
            onOpenChange={(open) => {
              if (!open) {
                setSchedule(null);
                setContinuation(undefined);
              }
            }}
          />
        </React.Suspense>
      )}
      {linking && (
        <ActivityTaskLinkDialog
          activity={linking}
          tasks={streak.tasks}
          open
          onOpenChange={(open) => {
            if (!open) setLinking(null);
          }}
        />
      )}
    </section>
  );
}
