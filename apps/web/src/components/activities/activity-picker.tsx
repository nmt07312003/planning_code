import * as React from "react";
import { Link } from "@tanstack/react-router";
import { format, parseISO } from "date-fns";
import { enGB } from "date-fns/locale";
import { Loader2, Search } from "lucide-react";
import type { LibraryActivity } from "@open-sunsama/types";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  DEFAULT_ACTIVITY_MINS,
  useActivityLibrary,
} from "@/hooks/useActivityLibrary";
import { cn } from "@/lib/utils";
import { ActivityIcon } from "./activity-icons";
import { Sticker } from "@/components/stickers";

export function formatActivityMinutes(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h${m}`;
}

export function activitySearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase();
}

export function ActivityDot({
  activity,
  className,
}: {
  activity: LibraryActivity;
  className?: string;
}) {
  return (
    <span
      className={cn("h-2.5 w-2.5 shrink-0 rounded-full", className)}
      style={{ backgroundColor: activity.color ?? "#6366F1" }}
    />
  );
}

/** Select reusable activities and add them to the chosen day in one action. */
export function ActivityPicker({
  date,
  children,
  align = "start",
}: {
  date: string;
  children: React.ReactElement;
  align?: "start" | "center" | "end";
}) {
  const { list, addActivitiesToDate } = useActivityLibrary();
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [selected, setSelected] = React.useState<Set<string>>(new Set());
  const [busy, setBusy] = React.useState(false);
  const submitting = React.useRef(false);
  const filtered = React.useMemo(() => {
    const q = activitySearchText(query.trim());
    return q
      ? list.filter((a) => activitySearchText(a.title).includes(q))
      : list;
  }, [list, query]);
  const chosen = list.filter((a) => selected.has(a.id));
  const totalMins = chosen.reduce(
    (sum, a) => sum + (a.estimatedMins ?? DEFAULT_ACTIVITY_MINS),
    0
  );
  const allVisible =
    filtered.length > 0 && filtered.every((a) => selected.has(a.id));
  const dayLabel = format(parseISO(date), "EEEE, d/M", { locale: enGB });

  React.useEffect(() => {
    setSelected(new Set());
    setQuery("");
  }, [open, date]);
  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const submit = async () => {
    if (!chosen.length || submitting.current) return;
    submitting.current = true;
    setBusy(true);
    try {
      const result = await addActivitiesToDate(chosen, date);
      setSelected(new Set(result.failedIds));
      if (!result.failedIds.length) setOpen(false);
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (!submitting.current) setOpen(next);
      }}
    >
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent
        align={align}
        className="w-[360px] max-w-[calc(100vw-24px)] p-0"
      >
        <div className="flex items-center gap-3 border-b border-border/60 px-4 py-3">
          <Sticker name="book" size={36} tilt={-6} />
          <div>
            <div className="text-sm font-semibold">Choose tasks for</div>
            <div className="text-sm capitalize text-muted-foreground">
              {dayLabel}
            </div>
          </div>
        </div>
        {list.length === 0 ? (
          <div className="px-4 py-5 text-center text-sm text-muted-foreground">
            Save your regular tasks in the library first.
            <Link
              to="/app/activities"
              onClick={() => setOpen(false)}
              className="mt-3 inline-flex rounded-lg bg-primary px-3 py-2 font-medium text-primary-foreground"
            >
              Create a library task
            </Link>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-2 border-b border-border/60 px-4">
              <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
              <input
                autoFocus
                value={query}
                disabled={busy}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Search the task library"
                placeholder="Search with or without accents…"
                className="h-11 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
              />
            </div>
            <div className="flex items-center justify-between px-4 py-2 text-sm">
              <span className="text-muted-foreground">
                {filtered.length} tasks
              </span>
              <button
                type="button"
                disabled={busy || !filtered.length}
                aria-pressed={allVisible}
                onClick={() =>
                  setSelected((prev) => {
                    const next = new Set(prev);
                    for (const a of filtered) {
                      if (allVisible) next.delete(a.id);
                      else next.add(a.id);
                    }
                    return next;
                  })
                }
                className="rounded px-1 py-1 font-medium text-primary disabled:opacity-40"
              >
                {allVisible ? "Clear selection" : "Select all results"}
              </button>
            </div>
            <fieldset
              disabled={busy}
              aria-label="Library tasks"
              className="max-h-[min(320px,40dvh)] overflow-y-auto px-2 pb-2"
            >
              {filtered.length === 0 ? (
                <p className="px-2 py-4 text-center text-sm text-muted-foreground">
                  No tasks found. Try another search.
                </p>
              ) : (
                filtered.map((a) => (
                  <label
                    key={a.id}
                    className={cn(
                      "flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2.5 text-sm hover:bg-accent",
                      selected.has(a.id) && "bg-primary/10"
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={selected.has(a.id)}
                      onChange={() => toggle(a.id)}
                      className="h-4 w-4 shrink-0 accent-[hsl(var(--primary))]"
                    />
                    <ActivityIcon name={a.icon} color={a.color} size="sm" />
                    <span className="min-w-0 flex-1 break-words">
                      {a.title}
                    </span>
                    <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                      {formatActivityMinutes(
                        a.estimatedMins ?? DEFAULT_ACTIVITY_MINS
                      )}
                    </span>
                  </label>
                ))
              )}
            </fieldset>
            <div className="space-y-2 border-t border-border/60 p-3">
              <div aria-live="polite" className="text-sm text-muted-foreground">
                {chosen.length
                  ? `${chosen.length} ${chosen.length === 1 ? "task" : "tasks"} selected · Estimated ${formatActivityMinutes(totalMins)}`
                  : "Choose the tasks you want to do that day."}
              </div>
              <button
                type="button"
                disabled={busy || !chosen.length}
                onClick={() => void submit()}
                className="flex min-h-10 w-full items-center justify-center gap-2 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground disabled:opacity-40"
              >
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                {busy
                  ? "Adding…"
                  : chosen.length
                    ? `Add ${chosen.length} ${chosen.length === 1 ? "task" : "tasks"}`
                    : "Select tasks to add"}
              </button>
              <Link
                to="/app/activities"
                onClick={(e) => {
                  if (busy) e.preventDefault();
                  else setOpen(false);
                }}
                className="block rounded py-1 text-center text-sm text-primary"
              >
                Manage library
              </Link>
            </div>
          </>
        )}
      </PopoverContent>
    </Popover>
  );
}
