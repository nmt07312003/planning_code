import * as React from "react";
import {
  addDays,
  addMonths,
  format,
  isSameMonth,
  isToday,
  parseISO,
  startOfDay,
  startOfMonth,
  startOfWeek,
  subMonths,
} from "date-fns";
import { enGB } from "date-fns/locale";
import { ChevronLeft, ChevronRight, Loader2, Repeat } from "lucide-react";
import type { LibraryActivity } from "@open-sunsama/types";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui";
import { useActivityLibrary } from "@/hooks/useActivityLibrary";
import { cn } from "@/lib/utils";
import {
  continuationDates,
  continuationStart,
  type StreakContinuation,
} from "@/lib/streak-continuation";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const key = (d: Date) => format(d, "yyyy-MM-dd");

/** Pick several days (and an optional start time) to add an activity to. */
export function ActivityScheduleDialog({
  activity,
  open,
  onOpenChange,
  continuation,
}: {
  activity: LibraryActivity | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  continuation?: StreakContinuation;
}) {
  const { addToDates } = useActivityLibrary();
  const [month, setMonth] = React.useState(() => startOfMonth(new Date()));
  const [selected, setSelected] = React.useState<Set<string>>(new Set());
  const [startTime, setStartTime] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const submitting = React.useRef(false);
  // Weekly repeat: weekdays (0 = Monday … 6 = Sunday) for N weeks from a start date.
  const [repeat, setRepeat] = React.useState(false);
  const [repeatDays, setRepeatDays] = React.useState<Set<number>>(
    new Set([0, 2, 4])
  );
  const [repeatWeeks, setRepeatWeeks] = React.useState(4);
  const [repeatFrom, setRepeatFrom] = React.useState(() => key(new Date()));
  const [extending, setExtending] = React.useState(!!continuation);
  const [extraDays, setExtraDays] = React.useState(15);

  const repeatDates = React.useMemo(() => {
    if (!repeat) return [];
    const from = startOfDay(parseISO(repeatFrom));
    if (Number.isNaN(from.getTime())) return [];
    const monday = startOfWeek(from, { weekStartsOn: 1 });
    const out: string[] = [];
    for (let w = 0; w < repeatWeeks; w++) {
      for (const d of [...repeatDays].sort()) {
        const date = addDays(monday, w * 7 + d);
        if (date >= from) out.push(key(date));
      }
    }
    return out;
  }, [repeat, repeatDays, repeatWeeks, repeatFrom]);

  const targetDates =
    extending && continuation
      ? continuationDates(continuation, extraDays)
      : repeat
        ? repeatDates
        : Array.from(selected);

  React.useEffect(() => {
    if (open) {
      setSelected(new Set());
      setStartTime("");
      setMonth(startOfMonth(new Date()));
      setRepeat(false);
      setRepeatFrom(key(new Date()));
      setExtending(!!continuation);
      setExtraDays(15);
    }
  }, [open, activity?.id, continuation]);

  const first = startOfWeek(month, { weekStartsOn: 1 });
  const days = Array.from({ length: 42 }, (_, i) => addDays(first, i));

  const toggle = (k: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(k)) next.delete(k);
      else next.add(k);
      return next;
    });

  /** Chips add their days; if every one is already picked, they remove them. */
  const toggleMany = (dates: Date[]) =>
    setSelected((prev) => {
      const keys = dates.map(key);
      const next = new Set(prev);
      const allIn = keys.every((k) => next.has(k));
      for (const k of keys) {
        if (allIn) next.delete(k);
        else next.add(k);
      }
      return next;
    });

  const today = new Date();
  const monday = startOfWeek(today, { weekStartsOn: 1 });
  const chips: { label: string; dates: Date[] }[] = [
    { label: "Today", dates: [today] },
    { label: "Tomorrow", dates: [addDays(today, 1)] },
    {
      label: "Days this week",
      dates: [0, 1, 2, 3, 4].map((i) => addDays(monday, i)),
    },
    { label: "Weekend", dates: [5, 6].map((i) => addDays(monday, i)) },
  ];

  const confirm = async () => {
    if (!activity || targetDates.length === 0 || submitting.current) return;
    submitting.current = true;
    setBusy(true);
    try {
      const result = await addToDates(
        activity,
        targetDates,
        startTime || undefined
      );
      if (result.failed === 0) onOpenChange(false);
      else {
        setExtending(false);
        setRepeat(false);
        setSelected(new Set(result.failedDates));
        setMonth(startOfMonth(parseISO(result.failedDates[0]!)));
      }
    } finally {
      setBusy(false);
      submitting.current = false;
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!submitting.current) onOpenChange(next);
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {extending ? "Extend streak schedule" : "Add to schedule"}
          </DialogTitle>
          <DialogDescription>
            {extending
              ? `Continue “${activity?.title}” on the same streak and keep your history.`
              : `Choose dates for “${activity?.title}”. Each date gets a separate task.`}
          </DialogDescription>
        </DialogHeader>

        <fieldset disabled={busy} className="min-w-0 space-y-4">
          {continuation && (
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={extending}
                onChange={(event) => setExtending(event.target.checked)}
              />
              Continue after the last scheduled date
            </label>
          )}
          {extending && continuation && (
            <div className="space-y-3 rounded-xl border bg-primary/5 p-3">
              <p className="text-xs text-muted-foreground">
                Starting on{" "}
                {format(parseISO(continuationStart(continuation)), "d/M/yyyy")}, using the same streak days.
              </p>
              <label className="flex items-center justify-between gap-3 text-sm">
                How many more days would you like to schedule?
                <input
                  type="number"
                  aria-label="Additional days"
                  min={1}
                  max={90}
                  step={1}
                  value={extraDays}
                  onChange={(event) => setExtraDays(Number(event.target.value))}
                  className="h-9 w-20 rounded-lg border bg-background px-2"
                />
              </label>
              <div className="flex gap-2">
                {[7, 15, 30].map((count) => (
                  <Button
                    key={count}
                    type="button"
                    size="sm"
                    variant={extraDays === count ? "default" : "outline"}
                    onClick={() => setExtraDays(count)}
                  >
                    {count} days
                  </Button>
                ))}
              </div>
              <p className="text-xs leading-5 text-muted-foreground">
                Add up to 90 days at a time. You can extend the schedule again. Scheduling doesn’t cap your streak or mark tasks as complete.
              </p>
              {!!targetDates.length && (
                <p className="text-xs">
                  This will create {targetDates.length} tasks from{" "}
                  {format(parseISO(targetDates[0]!), "d/M/yyyy")} to{" "}
                  {format(parseISO(targetDates.at(-1)!), "d/M/yyyy")}.
                </p>
              )}
            </div>
          )}
          {!extending && (
            <>
              <label className="flex cursor-pointer items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={repeat}
                  onChange={(e) => setRepeat(e.target.checked)}
                  className="h-4 w-4 accent-[hsl(var(--primary))]"
                />
                <Repeat className="h-3.5 w-3.5 text-muted-foreground" />
                Repeat weekly
              </label>

              {repeat ? (
                <div className="space-y-3 rounded-lg border border-border/60 p-3">
                  <div className="flex flex-wrap gap-1">
                    {WEEKDAYS.map((w, idx) => {
                      const on = repeatDays.has(idx);
                      return (
                        <button
                          key={w}
                          type="button"
                          aria-pressed={on}
                          onClick={() =>
                            setRepeatDays((prev) => {
                              const next = new Set(prev);
                              if (next.has(idx)) next.delete(idx);
                              else next.add(idx);
                              return next;
                            })
                          }
                          className={cn(
                            "h-8 w-10 rounded-md border text-[12px] font-medium transition-colors",
                            on
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border text-muted-foreground hover:text-foreground"
                          )}
                        >
                          {w}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-sm">
                    <label className="flex items-center gap-2">
                      From
                      <input
                        type="date"
                        value={repeatFrom}
                        onChange={(e) => setRepeatFrom(e.target.value)}
                        className="h-8 rounded-md border border-border bg-background px-2 text-sm outline-none focus:border-primary dark:[color-scheme:dark]"
                      />
                    </label>
                    <label className="flex items-center gap-2">
                      trong
                      <input
                        type="number"
                        min={1}
                        max={12}
                        value={repeatWeeks}
                        onChange={(e) =>
                          setRepeatWeeks(
                            Math.min(
                              12,
                              Math.max(1, Number(e.target.value) || 1)
                            )
                          )
                        }
                        className="h-8 w-16 rounded-md border border-border bg-background px-2 text-sm outline-none focus:border-primary"
                      />
                      weeks
                    </label>
                  </div>
                  <p className="text-[12px] text-muted-foreground">
                    {repeatDates.length > 0
                      ? `This will create ${repeatDates.length} tasks, from ${format(parseISO(repeatDates[0]!), "d/M")} to ${format(parseISO(repeatDates[repeatDates.length - 1]!), "d/M")}.`
                      : "Select at least one day of the week."}
                  </p>
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap gap-1.5">
                    {chips.map((c) => {
                      const active = c.dates.every((d) => selected.has(key(d)));
                      return (
                        <button
                          key={c.label}
                          type="button"
                          onClick={() => toggleMany(c.dates)}
                          className={cn(
                            "rounded-full border px-3 py-1 text-[12px] transition-colors",
                            active
                              ? "border-primary bg-primary/15 text-primary"
                              : "border-border text-muted-foreground hover:border-primary/50 hover:text-foreground"
                          )}
                        >
                          {c.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="rounded-lg border border-border/60 p-2">
                    <div className="mb-1 flex items-center justify-between px-1">
                      <button
                        type="button"
                        aria-label="Previous month"
                        onClick={() => setMonth((m) => subMonths(m, 1))}
                        className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <span className="text-sm font-semibold capitalize">
                        {format(month, "MMMM yyyy", { locale: enGB })}
                      </span>
                      <button
                        type="button"
                        aria-label="Next month"
                        onClick={() => setMonth((m) => addMonths(m, 1))}
                        className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="grid grid-cols-7 text-center text-[11px] text-muted-foreground">
                      {WEEKDAYS.map((w) => (
                        <div key={w} className="py-1">
                          {w}
                        </div>
                      ))}
                    </div>
                    <div className="grid grid-cols-7 gap-0.5">
                      {days.map((d) => {
                        const k = key(d);
                        const isSel = selected.has(k);
                        return (
                          <button
                            key={k}
                            type="button"
                            aria-pressed={isSel}
                            aria-label={format(d, "EEEE, d MMMM, yyyy", {
                              locale: enGB,
                            })}
                            onClick={() => toggle(k)}
                            className={cn(
                              "h-9 rounded-md text-[13px] tabular-nums transition-colors",
                              !isSameMonth(d, month) &&
                                "text-muted-foreground/40",
                              isToday(d) &&
                                !isSel &&
                                "font-semibold text-primary",
                              isSel
                                ? "bg-primary text-primary-foreground"
                                : "hover:bg-accent"
                            )}
                          >
                            {format(d, "d")}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}
            </>
          )}
          <label className="flex items-center justify-between gap-3 text-sm">
            <span>
              Start time{" "}
              <span className="text-muted-foreground">(optional)</span>
            </span>
            <input
              type="time"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className="h-9 rounded-md border border-border bg-background px-2 text-sm outline-none focus:border-primary dark:[color-scheme:dark]"
            />
          </label>
          {startTime && (
            <p className="-mt-2 text-[12px] text-muted-foreground">
              Each selected day will have a time block starting at {startTime}.
            </p>
          )}
        </fieldset>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={busy}
          >
            Cancel
          </Button>
          <Button
            onClick={() => void confirm()}
            disabled={busy || targetDates.length === 0}
          >
            {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {targetDates.length > 0
              ? `Add to ${targetDates.length} ${targetDates.length === 1 ? "day" : "days"}`
              : "Choose dates"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
