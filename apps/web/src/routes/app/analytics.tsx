import * as React from "react";
import { addDays, format, isSameDay, subDays } from "date-fns";
import { vi } from "date-fns/locale";
import type { TaskPriority } from "@open-sunsama/types";
import { useTasks } from "@/hooks/useTasks";
import { cn } from "@/lib/utils";
import { CheckCircle2, CalendarCheck, Timer } from "lucide-react";
import { Sticker } from "@/components/stickers";
import { Journey30Card } from "@/components/dashboard/journey30-card";

const DAYS = 14;
const PRIORITIES: { id: TaskPriority; label: string; color: string }[] = [
  { id: "P0", label: "P0 · Khẩn cấp", color: "bg-red-400" },
  { id: "P1", label: "P1 · Cao", color: "bg-amber-400" },
  { id: "P2", label: "P2 · Trung bình", color: "bg-indigo-400" },
  { id: "P3", label: "P3 · Thấp", color: "bg-slate-400" },
];

function formatMinutes(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = Math.round(mins % 60);
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

export default function AnalyticsPage() {
  const today = React.useMemo(() => new Date(), []);
  const from = subDays(today, DAYS - 1);
  const { data: tasks = [], isLoading } = useTasks({
    scheduledDateFrom: format(from, "yyyy-MM-dd"),
    scheduledDateTo: format(today, "yyyy-MM-dd"),
    limit: 1000,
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
  const tracked = tasks.reduce((s, t) => s + (t.actualMins ?? 0), 0);
  const estimated = done.reduce((s, t) => s + (t.estimatedMins ?? 0), 0);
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
      label: "Thời gian đã ghi",
      value: formatMinutes(tracked),
      hint: `ước lượng ${formatMinutes(estimated)} cho việc đã xong`,
      icon: Timer,
      badge: "bg-pastel-mint text-pastel-mint-fg",
      tint: "from-pastel-mint/50",
    },
    {
      label: "Ngày có kế hoạch",
      value: `${plannedDays} ngày`,
      hint: `trong ${DAYS} ngày qua`,
      icon: CalendarCheck,
      badge: "bg-pastel-peach text-pastel-peach-fg",
      tint: "from-pastel-peach/50",
    },
  ];

  return (
    <div className="h-full overflow-y-auto">
      <div className="max-w-[1280px] px-5 py-6 lg:px-8">
        <h1 className="flex items-center gap-2 text-[28px] font-bold tracking-tight">
          Thống kê
          <Sticker name="cap" size={38} tilt={-10} />
        </h1>
        <p className="mt-0.5 text-[13px] text-muted-foreground">
          Tiến độ {DAYS} ngày qua · hành trình tự check 30 ngày
        </p>

        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          {cards.map((c) => (
            <div
              key={c.label}
              className={cn(
                "flex items-start gap-3 rounded-2xl border border-border/60 bg-card bg-gradient-to-br to-transparent px-5 py-4",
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
                  {c.value}
                </div>
                <div className="mt-0.5 text-[12px] text-muted-foreground">
                  {c.hint}
                </div>
              </div>
            </div>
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
          <div className="mt-4 flex h-48 gap-1 sm:gap-2">
            {perDay.map((p) => (
              <div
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
              </div>
            ))}
          </div>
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
