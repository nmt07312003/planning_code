import * as React from "react";
import {
  addDays,
  format,
  isSameDay,
  subDays,
  startOfWeek,
  parseISO,
} from "date-fns";
import { vi } from "date-fns/locale";
import type { TaskPriority } from "@open-sunsama/types";
import { Link, useSearch, useNavigate } from "@tanstack/react-router";
import { useAuth } from "@/hooks/useAuth";
import { useWorkSessions } from "@/hooks/useWorkSessions";
import { calendarDay, shiftDay } from "@/lib/planning-streak";
import {
  focusDayWindow,
  focusDuration,
  sessionSeconds,
} from "@/lib/focus-report";
import { useTasks } from "@/hooks/useTasks";
import { cn } from "@/lib/utils";
import {
  CheckCircle2,
  CalendarCheck,
  Timer,
  ChevronLeft,
  ChevronRight,
  ArrowUpRight,
} from "lucide-react";
import { Sticker } from "@/components/stickers";
import { Journey30Card } from "@/components/dashboard/journey30-card";

const PRIORITIES: { id: TaskPriority; label: string; color: string }[] = [
  { id: "P0", label: "P0 · Khẩn cấp", color: "bg-red-400" },
  { id: "P1", label: "P1 · Cao", color: "bg-amber-400" },
  { id: "P2", label: "P2 · Trung bình", color: "bg-indigo-400" },
  { id: "P3", label: "P3 · Thấp", color: "bg-slate-400" },
];

export default function AnalyticsPage() {
  const { user } = useAuth();
  const search = useSearch({ from: "/app/analytics" });
  const navigate = useNavigate();
  const zone =
    user?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone;
  const [now, setNow] = React.useState(() => new Date());
  React.useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30000);
    return () => window.clearInterval(id);
  }, []);
  const todayKey = calendarDay(now, zone);
  const today = parseISO(todayKey);
  const date = search.date ?? todayKey;
  const anchor = parseISO(date);
  const period = search.period ?? "past";
  const DAYS = period === "past" ? 14 : 7;
  const from =
    period === "week"
      ? startOfWeek(anchor, { weekStartsOn: 1 })
      : period === "next"
        ? anchor
        : subDays(anchor, 13);
  const to = addDays(from, DAYS - 1);
  const fromKey = format(from, "yyyy-MM-dd");
  const toKey = format(to, "yyyy-MM-dd");
  const rangeStart = focusDayWindow(fromKey, zone).start;
  const rangeEnd = focusDayWindow(toKey, zone).end;
  const {
    data: tasks = [],
    isLoading,
    isError,
  } = useTasks({
    scheduledDateFrom: fromKey,
    scheduledDateTo: toKey,
    limit: 1000,
  });
  const sessionsQuery = useWorkSessions(
    rangeStart.toISOString(),
    rangeEnd.toISOString(),
    { respectVisibility: false, merge: false }
  );
  const focusDate =
    todayKey >= fromKey && todayKey <= toKey ? todayKey : fromKey;
  const changePeriod = (nextDate: string, nextPeriod = period) =>
    void navigate({
      to: "/app/analytics",
      search: { date: nextDate, period: nextPeriod },
    });

  const days = Array.from({ length: DAYS }, (_, i) => addDays(from, i));
  const perDay = days.map((d) => {
    const key = format(d, "yyyy-MM-dd");
    const list = tasks.filter((t) => t.scheduledDate === key);
    return {
      d,
      total: list.length,
      done: list.filter((t) => t.completedAt).length,
    };
  });
  const maxTotal = Math.max(1, ...perDay.map((p) => p.total));

  const done = tasks.filter((t) => t.completedAt);
  const trackedSeconds = (sessionsQuery.data ?? []).reduce(
    (sum, session) => sum + sessionSeconds(session, rangeStart, rangeEnd, now),
    0
  );
  const completion = tasks.length
    ? Math.round((done.length / tasks.length) * 100)
    : 0;

  const plannedDays = perDay.filter((day) => day.total > 0).length;

  const cards = [
    {
      label: "Tỷ lệ hoàn thành",
      value: `${completion}%`,
      hint: `${done.length}/${tasks.length} công việc`,
      icon: CheckCircle2,
      badge: "bg-pastel-violet text-pastel-violet-fg",
      tint: "from-pastel-violet/50",
    },
    {
      label: "Thời gian tập trung",
      value: sessionsQuery.isError
        ? "Chưa tải được"
        : focusDuration(trackedSeconds),
      hint: "Bấm để xem từng việc và từng phiên",
      icon: Timer,
      badge: "bg-pastel-mint text-pastel-mint-fg",
      tint: "from-pastel-mint/50",
    },
    {
      label: "Ngày có kế hoạch",
      value: `${plannedDays} ngày`,
      hint: `trong khoảng ${format(from, "d/M")} – ${format(to, "d/M")}`,
      icon: CalendarCheck,
      badge: "bg-pastel-peach text-pastel-peach-fg",
      tint: "from-pastel-peach/50",
    },
  ];

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto w-full max-w-[1280px] px-4 py-5 sm:px-6">
        <h1 className="flex items-center gap-2 text-[28px] font-bold tracking-tight">
          Thống kê
          <Sticker name="cap" size={38} tilt={-10} />
        </h1>
        <p className="mt-0.5 text-[13px] text-muted-foreground">
          Kế hoạch trong khoảng bạn chọn · hành trình tự check được lưu bên dưới
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <select
            aria-label="Khoảng thống kê"
            value={period}
            onChange={(e) =>
              changePeriod(date, e.target.value as "past" | "week" | "next")
            }
            className="min-h-9 rounded-lg border border-border bg-card px-2 text-sm"
          >
            <option value="past">14 ngày qua</option>
            <option value="week">Một tuần</option>
            <option value="next">7 ngày từ ngày chọn</option>
          </select>
          <button
            type="button"
            aria-label="Khoảng trước"
            onClick={() => changePeriod(shiftDay(date, -DAYS))}
            className="rounded-lg border border-border p-2 hover:bg-accent"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <input
            aria-label="Ngày mốc thống kê"
            type="date"
            value={date}
            onChange={(e) => e.target.value && changePeriod(e.target.value)}
            className="min-h-9 min-w-0 rounded-lg border border-border bg-card px-2 text-sm"
          />
          <button
            type="button"
            aria-label="Khoảng sau"
            onClick={() => changePeriod(shiftDay(date, DAYS))}
            className="rounded-lg border border-border p-2 hover:bg-accent"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => changePeriod(todayKey)}
            className="rounded-lg px-2 py-2 text-xs hover:bg-accent"
          >
            Hôm nay
          </button>
          <span className="text-xs text-muted-foreground">
            {format(from, "d/M/yyyy")} – {format(to, "d/M/yyyy")}
          </span>
        </div>
        {isError && (
          <p role="alert" className="mt-3 text-sm text-destructive">
            Chưa tải được công việc. Số liệu không thể cập nhật khi mất kết nối.
          </p>
        )}
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {cards.map((c) => (
            <Link
              to={
                c.label === "Thời gian tập trung" ? "/app/focus" : "/app/board"
              }
              search={{ date: focusDate }}
              title={
                c.label === "Thời gian tập trung"
                  ? "Xem lịch sử tập trung theo ngày"
                  : "Xem công việc"
              }
              key={c.label}
              className={cn(
                "flex items-start gap-3 rounded-2xl border border-border/60 bg-card bg-gradient-to-br to-transparent px-4 py-3 transition-colors hover:border-primary/50",
                c.tint
              )}
            >
              <span
                className={cn(
                  "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl",
                  c.badge
                )}
              >
                <c.icon className="h-5 w-5" strokeWidth={2.2} />
              </span>
              <div className="min-w-0">
                <div className="text-[13px] text-muted-foreground">
                  {c.label}
                </div>
                <div className="mt-0.5 text-[28px] font-bold leading-tight">
                  {isLoading && c.label !== "Thời gian tập trung"
                    ? "…"
                    : c.value}
                </div>
                <div className="mt-0.5 text-[12px] text-muted-foreground">
                  {c.hint}
                </div>
              </div>
            </Link>
          ))}
        </div>

        <div className="mt-6 rounded-xl border border-border/60 bg-card p-5">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <h2 className="text-[15px] font-semibold">Công việc mỗi ngày</h2>
            <span className="ml-auto flex items-center gap-1.5 text-[12px] text-muted-foreground">
              <span className="h-2.5 w-2.5 rounded-sm bg-primary" /> Xong
            </span>
            <span className="flex items-center gap-1.5 text-[12px] text-muted-foreground">
              <span className="h-2.5 w-2.5 rounded-sm bg-muted-foreground/30" />{" "}
              Dự kiến
            </span>
          </div>
          {!isLoading && !isError && tasks.length === 0 ? (
            <div className="flex min-h-40 flex-col items-center justify-center gap-3 text-center">
              <Sticker name="notebook" size={44} />
              <p className="text-sm text-muted-foreground">
                Chưa có công việc được lên kế hoạch từ {format(from, "d/M")} đến{" "}
                {format(to, "d/M")}.
              </p>
              <button
                type="button"
                onClick={() => changePeriod(todayKey, "next")}
                className="inline-flex items-center gap-1 text-sm font-medium text-primary"
              >
                Xem 7 ngày tới <ArrowUpRight className="h-4 w-4" />
              </button>
              <p className="text-xs text-muted-foreground">
                Mẫu trong Thư viện chỉ được tính khi bạn thêm vào một ngày.
              </p>
            </div>
          ) : (
            <div className="mt-4 flex h-48 gap-1 sm:gap-2">
              {perDay.map((p) => (
                <Link
                  to="/app/focus"
                  search={{ date: format(p.d, "yyyy-MM-dd") }}
                  aria-label={`Xem ngày ${format(p.d, "d/M")}: xong ${p.done}/${p.total} việc`}
                  key={p.d.toISOString()}
                  className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5"
                >
                  <div className="flex min-h-0 w-full flex-1 items-end justify-center">
                    <div
                      className="relative w-full max-w-[36px] overflow-hidden rounded-md bg-muted-foreground/20"
                      style={{
                        height: `${(p.total / maxTotal) * 100}%`,
                        minHeight: p.total ? 6 : 2,
                      }}
                      title={`${format(p.d, "EEE d/M", { locale: vi })}: xong ${p.done}/${p.total}`}
                    >
                      <div
                        className="absolute inset-x-0 bottom-0 bg-primary"
                        style={{
                          height: p.total ? `${(p.done / p.total) * 100}%` : 0,
                        }}
                      />
                    </div>
                  </div>
                  <span
                    className={cn(
                      "text-[10.5px] text-muted-foreground",
                      isSameDay(p.d, today) && "font-semibold text-primary"
                    )}
                  >
                    {format(p.d, "EEEEE", { locale: vi })}
                  </span>
                </Link>
              ))}
            </div>
          )}
          {isLoading && (
            <p className="mt-2 text-[12px] text-muted-foreground">Đang tải…</p>
          )}
        </div>

        <div className="mt-4 rounded-xl border border-border/60 bg-card p-5">
          <h2 className="text-[15px] font-semibold">Theo mức ưu tiên</h2>
          <div className="mt-4 space-y-3">
            {PRIORITIES.map((p) => {
              const list = tasks.filter((t) => t.priority === p.id);
              const d = list.filter((t) => t.completedAt).length;
              const pct = list.length ? (d / list.length) * 100 : 0;
              return (
                <div key={p.id} className="flex items-center gap-3 text-[13px]">
                  <span className="w-28 shrink-0 text-muted-foreground">
                    {p.label}
                  </span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                    <div
                      className={cn("h-full rounded-full", p.color)}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="w-14 shrink-0 text-right tabular-nums text-muted-foreground">
                    {d}/{list.length}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
        <Journey30Card />
      </div>
    </div>
  );
}
