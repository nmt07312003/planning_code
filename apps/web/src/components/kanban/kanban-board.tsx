import * as React from "react";
import { useNavigate, useSearch } from "@tanstack/react-router";
import type { Task } from "@open-sunsama/types";
import {
  SHORTCUTS,
  matchesShortcut,
  shouldIgnoreShortcut,
} from "@/hooks/useKeyboardShortcuts";
import { useKanbanRangePrefetch } from "@/hooks/useKanbanRangePrefetch";
import { DayColumn } from "./day-column";
import { TaskModal } from "./task-modal.lazy";
import { KanbanBoardToolbar, useSortPreference } from "./kanban-board-toolbar";
import { KanbanNavigationProvider } from "./kanban-navigation-context";
import { addDays, format, startOfDay, startOfWeek } from "date-fns";

export type BoardMode = "board" | "day";

/** Show the selected week by default; single-day choices live in the URL. */
export function useBoardMode(): [BoardMode, (mode: BoardMode) => void] {
  const navigate = useNavigate();
  const { view } = useSearch({ strict: false }) as { view?: BoardMode };
  const update = React.useCallback(
    (next: BoardMode) => {
      void navigate({
        to: "/app/board",
        search: (previous) => ({ ...previous, view: next }),
        resetScroll: false,
      });
    },
    [navigate]
  );
  return [view ?? "board", update];
}

interface KanbanBoardProps {
  children?: React.ReactNode;
  onFirstVisibleDateChange?: (date: Date | null) => void;
  onDateSelect?: (date: Date) => void;
  mode?: BoardMode;
  onModeChange?: (mode: BoardMode) => void;
  dayAside?: React.ReactNode;
}

/** A bounded Monday–Sunday board, with an optional single-day view. */
export function KanbanBoard({
  children,
  onFirstVisibleDateChange,
  mode: modeProp,
  onModeChange,
  dayAside,
}: KanbanBoardProps) {
  const navigate = useNavigate();
  const { date: dateParam, q = "" } = useSearch({ strict: false }) as {
    date?: string;
    q?: string;
  };
  // Derive the selection from the URL so Back/Forward restores the exact view.
  const day = React.useMemo(
    () =>
      startOfDay(dateParam ? new Date(`${dateParam}T00:00:00`) : new Date()),
    [dateParam]
  );
  const [ownMode, setOwnMode] = useBoardMode();
  const mode = modeProp ?? ownMode;
  const setMode = onModeChange ?? setOwnMode;
  const isDay = mode === "day";
  const weekStart = React.useMemo(
    () => startOfWeek(day, { weekStartsOn: 1 }),
    [day]
  );
  const weekKey = format(weekStart, "yyyy-MM-dd");
  const dates = Array.from({ length: 7 }, (_, index) =>
    addDays(weekStart, index)
  );
  const containerRef = React.useRef<HTMLDivElement>(null);
  const [selectedTask, setSelectedTask] = React.useState<Task | null>(null);
  const [sortBy, onSortChange] = useSortPreference();

  const navigateToDate = React.useCallback(
    (date: Date) => {
      void navigate({
        to: "/app/board",
        search: (previous) => ({
          ...previous,
          date: format(date, "yyyy-MM-dd"),
        }),
        resetScroll: false,
      });
    },
    [navigate]
  );
  const nav = React.useMemo(
    () => ({
      navigatePrevious: () =>
        navigateToDate(addDays(isDay ? day : weekStart, isDay ? -1 : -7)),
      navigateNext: () =>
        navigateToDate(addDays(isDay ? day : weekStart, isDay ? 1 : 7)),
      navigateToToday: () => navigateToDate(new Date()),
      navigateToDate,
    }),
    [isDay, day, weekStart, navigateToDate]
  );

  // One range request for exactly the current week (or the selected day).
  useKanbanRangePrefetch({
    centerDate: isDay ? day : addDays(weekStart, 3),
    bufferDays: isDay ? 0 : 3,
  });
  React.useLayoutEffect(() => {
    if (containerRef.current) containerRef.current.scrollLeft = 0;
  }, [weekKey, isDay]);
  React.useEffect(() => {
    onFirstVisibleDateChange?.(day);
  }, [day, onFirstVisibleDateChange]);
  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.repeat ||
        shouldIgnoreShortcut(event) ||
        document.querySelector(
          '[role="dialog"], [role="menu"], [role="listbox"]'
        )
      )
        return;
      if (matchesShortcut(event, SHORTCUTS.todayView!)) {
        event.preventDefault();
        void navigate({
          to: "/app/board",
          search: (previous) => ({
            ...previous,
            view: "day",
            date: format(new Date(), "yyyy-MM-dd"),
          }),
          resetScroll: false,
        });
      } else if (matchesShortcut(event, SHORTCUTS.boardView!)) {
        event.preventDefault();
        setMode("board");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [navigate, setMode]);
  const navigationContextValue = React.useMemo(
    () => ({ ...nav, selectTask: setSelectedTask }),
    [nav]
  );

  return (
    <KanbanNavigationProvider value={navigationContextValue}>
      <div className="flex h-full flex-col bg-canvas">
        <KanbanBoardToolbar
          onNavigatePrevious={nav.navigatePrevious}
          onNavigateNext={nav.navigateNext}
          onNavigateToday={nav.navigateToToday}
          onNavigateToDate={navigateToDate}
          firstVisibleDate={day}
          mode={mode}
          onModeChange={setMode}
          sortBy={sortBy}
          onSortChange={onSortChange}
          searchQuery={q}
          onSearchQueryChange={(query) => {
            void navigate({
              to: "/app/board",
              search: (previous) => ({ ...previous, q: query || undefined }),
              replace: true,
              resetScroll: false,
            });
          }}
        />
        {isDay ? (
          <div className="mx-auto flex min-h-0 w-full max-w-5xl flex-1 justify-center gap-5 overflow-hidden px-4 pb-4">
            <DayColumn
              key={format(day, "yyyy-MM-dd")}
              date={day}
              dateString={format(day, "yyyy-MM-dd")}
              onSelectTask={setSelectedTask}
              sortBy={sortBy}
              searchQuery={q}
              wide
            />
            {dayAside && (
              <div className="hidden h-full shrink-0 lg:block">{dayAside}</div>
            )}
          </div>
        ) : (
          <div
            ref={containerRef}
            className="scrollbar-thin min-h-0 flex-1 overflow-x-auto overflow-y-hidden px-2 pb-2"
          >
            <div
              className="grid h-full min-w-[1260px] grid-cols-7 gap-2"
              aria-label="Công việc trong tuần"
            >
              {dates.map((date) => (
                <DayColumn
                  key={format(date, "yyyy-MM-dd")}
                  date={date}
                  dateString={format(date, "yyyy-MM-dd")}
                  onSelectTask={setSelectedTask}
                  onDateClick={navigateToDate}
                  sortBy={sortBy}
                  searchQuery={q}
                  week
                />
              ))}
            </div>
          </div>
        )}
        {!isDay && (
          <p className="shrink-0 border-t border-border/40 bg-card/60 px-4 py-2 text-xs text-muted-foreground">
            Thứ Hai – Chủ Nhật · Dùng mũi tên để đổi tuần. Cuộn ngang để xem đủ
            7 ngày trên màn nhỏ.
          </p>
        )}
        <TaskModal
          task={selectedTask}
          open={selectedTask !== null}
          onOpenChange={(open) => {
            if (!open) setSelectedTask(null);
          }}
        />
      </div>
      {children}
    </KanbanNavigationProvider>
  );
}
