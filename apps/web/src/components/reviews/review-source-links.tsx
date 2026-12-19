import * as React from "react";
import { Link } from "@tanstack/react-router";
import type { Idea, Task } from "@open-sunsama/types";
import { ClipboardPenLine } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { calendarDay } from "@/lib/planning-streak";
import { completedBy, isReviewed, reviewKey } from "@/lib/review-journal";

export function useReviewToday() {
  const { user } = useAuth();
  const zone =
    user?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone;
  const [today, setToday] = React.useState(() => calendarDay(new Date(), zone));
  React.useEffect(() => {
    const refresh = () => setToday(calendarDay(new Date(), zone));
    refresh();
    const id = window.setInterval(refresh, 30000);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(id);
      window.removeEventListener("focus", refresh);
    };
  }, [zone]);
  return { user, zone, today };
}
export function ReviewDayLink({
  tasks,
  date,
}: {
  tasks: Task[];
  date: string;
}) {
  const { user, zone, today } = useReviewToday();
  if (date >= today) return null;
  const missed = tasks.filter(
    (task) => !completedBy(task.completedAt, date, zone)
  );
  if (!missed.length) return null;
  const pending = missed.filter(
    (task) =>
      !user?.preferences?.reviewJournal?.entries.some(
        (entry) =>
          reviewKey(entry) === `task:${task.id}:${date}` && isReviewed(entry)
      )
  ).length;
  return (
    <Link
      to="/app/review"
      search={{ date, kind: "task", status: pending ? "pending" : "reviewed" }}
      className="mt-2 flex items-center gap-1.5 rounded-lg bg-pastel-peach/40 px-2 py-2 text-xs font-medium text-pastel-peach-fg hover:bg-pastel-peach"
    >
      <ClipboardPenLine className="h-3.5 w-3.5 shrink-0" />
      {pending ? `${pending} ${pending === 1 ? "item" : "items"} to review` : "Day reviewed"}
    </Link>
  );
}
export function RoadmapReviewBadge({ idea }: { idea: Idea }) {
  const { user, zone, today } = useReviewToday();
  const date = user?.preferences?.reviewJournal?.roadmapDates[idea.id];
  if (!date) return null;
  const missed = date < today && !completedBy(idea.completedAt, date, zone);
  const explained = user?.preferences?.reviewJournal?.entries.some(
    (entry) =>
      reviewKey(entry) === `roadmap:${idea.id}:${date}` && isReviewed(entry)
  );
  return (
    <div className="mt-1 text-[11px] text-muted-foreground">
      Planned {date.split("-").reverse().join("/")}
      {missed && (
        <Link
          to="/app/review"
          search={{ date, kind: "roadmap", item: `roadmap:${idea.id}:${date}` }}
          onClick={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
          className="ml-2 font-medium text-primary hover:underline"
        >
          {explained ? "Reviewed" : "Needs review"}
        </Link>
      )}
    </div>
  );
}
