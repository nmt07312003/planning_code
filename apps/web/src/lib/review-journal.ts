import type {
  Idea,
  ReviewEntry,
  ReviewJournal,
  Task,
  UserPreferences,
} from "@open-sunsama/types";
import { calendarDay, shiftDay } from "./planning-streak";
import { groupedStreak, ALL_STREAK_DAYS } from "./grouped-streak";

export const reviewKey = (
  entry: Pick<ReviewEntry, "kind" | "sourceId" | "date">
) => `${entry.kind}:${entry.sourceId}:${entry.date}`;
export const isReviewed = (entry: ReviewEntry) =>
  !!entry.reviewedAt && !!entry.reason?.trim();
export function setReviewDeleted(
  journal: ReviewJournal,
  items: ReviewEntry[],
  at?: string
): ReviewJournal {
  const keys = new Set(items.map(reviewKey));
  const captured = captureReviews(journal, items);
  return {
    ...captured,
    entries: captured.entries.map((entry) => {
      if (!keys.has(reviewKey(entry))) return entry;
      const { deletedAt: _deleted, ...saved } = entry;
      return at ? { ...saved, deletedAt: at } : saved;
    }),
  };
}
export const emptyReviewJournal = (): ReviewJournal => ({
  entries: [],
  roadmapDates: {},
});
export const restoredStreakDates = (
  journal: ReviewJournal | undefined,
  sourceId: string
) =>
  (journal?.entries ?? [])
    .filter(
      (entry) =>
        entry.kind === "streak" &&
        entry.sourceId === sourceId &&
        isReviewed(entry) &&
        !!entry.streakRestoredAt
    )
    .map((entry) => entry.date);
export const completedBy = (
  completedAt: Date | string | null,
  date: string,
  zone: string
) => !!completedAt && calendarDay(new Date(completedAt), zone) <= date;

export function reviewCandidates({
  tasks,
  ideas,
  preferences,
  today,
  zone,
  from,
  to,
  capturedAt,
}: {
  tasks: Task[];
  ideas: Idea[];
  preferences?: UserPreferences | null;
  today: string;
  zone: string;
  from: string;
  to: string;
  capturedAt: string;
}): ReviewEntry[] {
  const out = new Map<string, ReviewEntry>();
  const inRange = (date: string) => date >= from && date <= to && date < today;
  const add = (entry: Omit<ReviewEntry, "capturedAt">) => {
    if (
      preferences?.reviewJournal?.entries.some(
        (saved) => reviewKey(saved) === reviewKey(entry) && saved.deletedAt
      )
    )
      return;
    if (inRange(entry.date)) {
      const record = {
        ...entry,
        title: entry.title.slice(0, 200),
        context: entry.context.slice(0, 300),
        capturedAt,
      };
      out.set(reviewKey(record), record);
    }
  };
  for (const task of tasks) {
    if (
      task.scheduledDate &&
      inRange(task.scheduledDate) &&
      !completedBy(task.completedAt, task.scheduledDate, zone)
    )
      add({
        kind: "task",
        sourceId: task.id,
        date: task.scheduledDate,
        title: task.title,
        context: task.completedAt
          ? "Hoàn thành sau ngày kế hoạch"
          : "Chưa hoàn thành khi ngày kế hoạch kết thúc",
      });
  }
  const activities = preferences?.activityLibrary ?? [];
  const habits = [
    ...(preferences?.streakGroups ?? [])
      .filter((g) => g.enabled !== false)
      .map((g) => ({ ...g, sourceId: `group:${g.id}` })),
    ...activities
      .filter((a) => a.streakEnabled)
      .map((a) => ({
        sourceId: `activity:${a.id}`,
        title: a.title,
        activityIds: [a.id],
        dailyTarget: 1,
        weekdays: ALL_STREAK_DAYS,
      })),
  ];
  for (const habit of habits) {
    const summary = groupedStreak(
      habit,
      tasks,
      today,
      zone,
      restoredStreakDates(preferences?.reviewJournal, habit.sourceId)
    );
    const first = [...summary.plannedDays].sort()[0];
    if (!first) continue;
    // At most the requested month, never years of empty days before a habit starts.
    let day = from > first ? from : first;
    for (
      let n = 0;
      day <= to && day < today && n < 31;
      n++, day = shiftDay(day, 1)
    ) {
      const progress = summary.progressForDay(day);
      if (
        progress.required &&
        !progress.restored &&
        progress.completed < progress.target
      )
        add({
          kind: "streak",
          sourceId: habit.sourceId,
          date: day,
          title: habit.title,
          context: progress.planned
            ? `Mục tiêu chuỗi: hoàn thành đúng ngày ${progress.completed}/${progress.target} việc`
            : "Đã bắt đầu duy trì nhưng ngày này chưa có kế hoạch để nối chuỗi",
        });
    }
  }
  for (const idea of ideas) {
    const date = preferences?.reviewJournal?.roadmapDates[idea.id];
    if (date && !completedBy(idea.completedAt, date, zone))
      add({
        kind: "roadmap",
        sourceId: idea.id,
        boardId: idea.boardId,
        date,
        title: idea.title,
        context: idea.completedAt
          ? "Hoàn thành sau ngày dự kiến của bước lộ trình"
          : "Chưa hoàn thành bước lộ trình đúng ngày dự kiến",
      });
  }
  return [...out.values()].sort(
    (a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title)
  );
}

/** Save a missed-day snapshot once. Source changes never erase an explanation. */
export function captureReviews(
  journal: ReviewJournal,
  candidates: ReviewEntry[]
): ReviewJournal {
  const entries = new Map(
    journal.entries.map((entry) => [reviewKey(entry), entry])
  );
  for (const candidate of candidates)
    if (!entries.has(reviewKey(candidate)))
      entries.set(reviewKey(candidate), candidate);
  if (entries.size > 1000)
    throw new Error("Nhật ký đã đủ 1000 mục. Các mục cũ được giữ nguyên.");
  return { ...journal, entries: [...entries.values()] };
}

export function explainReviews(
  journal: ReviewJournal,
  items: ReviewEntry[],
  reason: string,
  nextStep: string,
  at: string,
  restoreStreaks = false
): ReviewJournal {
  if (!reason.trim())
    throw new Error("Hãy ghi lý do trước khi lưu giải trình.");
  const keys = new Set(items.map(reviewKey));
  const next = captureReviews(journal, items);
  return {
    ...next,
    entries: next.entries.map((entry) => {
      if (!keys.has(reviewKey(entry))) return entry;
      const { streakRestoredAt: _previous, ...snapshot } = entry;
      return {
        ...snapshot,
        reason: reason.trim(),
        nextStep: nextStep.trim(),
        reviewedAt: at,
        ...(restoreStreaks && entry.kind === "streak"
          ? { streakRestoredAt: entry.streakRestoredAt ?? at }
          : {}),
      };
    }),
  };
}
