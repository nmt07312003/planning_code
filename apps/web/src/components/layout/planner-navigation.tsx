import {
  ArrowLeft,
  CircleHelp,
  ArrowUpRight,
  House,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { useState } from "react";
import {
  Link,
  useCanGoBack,
  useRouter,
  useRouterState,
} from "@tanstack/react-router";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

const screens = {
  "/app/dashboard": {
    title: "Overview",
    description: "Plan your week and schedule tasks",
  },
  "/app/calendar": {
    title: "Calendar",
    description: "Drag time blocks to reschedule or resize them",
  },
  "/app/board": {
    title: "Task board",
    description: "Complete tasks, edit details and add subtasks",
  },
  "/app/tasks": {
    title: "Task list",
    description: "Search, filter and view all tasks",
  },
  "/app/activities": {
    title: "Task library",
    description: "Create reusable task templates",
  },
  "/app/focus": {
    title: "Focus",
    description: "Choose a task by date and review your focus sessions",
  },
  "/app/analytics": {
    title: "Statistics",
    description: "Review your progress and time spent",
  },
  "/app/review": {
    title: "Daily review",
    description: "Record why you missed a commitment",
  },
  "/app/streaks": {
    title: "Streaks",
    description: "Track the habits you want to maintain",
  },
  "/app/nbteaa": {
    title: "For nbteaa",
    description: "Your personal plans and garden",
  },
  "/app/ideas": {
    title: "Roadmap",
    description: "Break big goals into smaller steps",
  },
  "/app/more": {
    title: "More",
    description: "Explore your workspace",
  },
} as const;
const steps = [
  {
    to: "/app/activities",
    title: "1. Create a template in the task library",
    text: "Save a recurring activity like studying English, then pick the days to add it to.",
  },
  {
    to: "/app/dashboard",
    title: "2. Plan your week in Overview",
    text: "Choose tasks for the day and drag them into free time slots. Use the bin icon to delete a scheduled task.",
  },
  {
    to: "/app/board",
    title: "3. Check off tasks on the task board",
    text: "Weeks run from Monday to Sunday. Use the arrows to change weeks or select Day to focus on one date. Open a task to add notes, create subtasks or start a focus session.",
  },
  {
    to: "/app/calendar",
    title: "View your schedule in Calendar",
    text: "Calendar, Overview and the task board share the same tasks. Changes appear in all three views.",
  },
  {
    to: "/app/ideas",
    title: "Track each step on your roadmap",
    text: "Select the circle next to a step to mark it complete. Your notes stay in place. Select it again to reopen the step.",
  },
  {
    to: "/app/streaks",
    title: "Track a group of habits together",
    text: "Group reading and listening under English or combine several gym exercises. Only tasks completed on the scheduled day count towards the daily target.",
  },
  {
    to: "/app/analytics",
    title: "Check in on a 30-day journey",
    text: "Select Start journey at the bottom of Statistics. Check in manually each day, independently of tasks and streaks. Select a day again to undo a check-in.",
  },
] as const;

export function PlannerNavigation() {
  const [helpOpen, setHelpOpen] = useState(false);
  const path = useRouterState({ select: (state) => state.location.pathname });
  const router = useRouter();
  const canGoBack = useCanGoBack();
  const screen = screens[path as keyof typeof screens];
  if (!screen) return null;
  return (
    <div className="flex min-h-11 shrink-0 items-center gap-3 border-b border-border/50 bg-canvas px-3 py-1.5 text-xs lg:mr-1.5 lg:mt-1.5 lg:rounded-t-lg">
      <button
        type="button"
        onClick={() =>
          canGoBack
            ? router.history.back()
            : void router.navigate({ to: "/app/dashboard" })
        }
        className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-lg px-2 text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
        title="Go back to the previous screen"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Back
      </button>
      <div className="min-w-0 border-l border-border pl-3">
        <p className="truncate font-semibold">{screen.title}</p>
        <p className="hidden truncate text-muted-foreground sm:block">
          {screen.description}
        </p>
      </div>
      <a
        href="/finance/"
        aria-label="Switch to Finance"
        title="Switch to Finance"
        className="ml-auto inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-lg bg-primary/10 px-2.5 font-medium text-primary hover:bg-primary/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
      >
        <Wallet className="h-4 w-4" />
        <span className="hidden sm:inline">Switch to Finance</span>
      </a>
      <a
        href="/investment/"
        aria-label="Switch to Investments"
        title="Switch to Investments"
        className="inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-lg bg-primary/10 px-2.5 font-medium text-primary hover:bg-primary/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
      >
        <TrendingUp className="h-4 w-4" />
        <span className="hidden sm:inline">Investments</span>
      </a>
      <Link
        to="/"
        aria-label="Home"
        title="Choose Planner, Finance or Investments"
        className="inline-flex min-h-8 shrink-0 items-center justify-center rounded-lg px-2 text-muted-foreground hover:bg-accent hover:text-foreground"
      >
        <House className="h-4 w-4" />
      </Link>
      <Popover open={helpOpen} onOpenChange={setHelpOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            className="inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-lg bg-primary/5 px-2.5 font-medium text-primary hover:bg-primary/10"
          >
            <CircleHelp className="h-3.5 w-3.5" /> How to use
          </button>
        </PopoverTrigger>
        <PopoverContent
          align="end"
          className="max-h-[80dvh] w-[min(360px,calc(100vw-24px))] overflow-y-auto rounded-2xl p-4"
        >
          <p className="mb-3 text-sm font-semibold">
            Một ngày nhẹ nhàng hơn 🌱
          </p>
          <div className="space-y-1">
            {steps.map((step) => (
              <Link
                key={step.to}
                to={step.to}
                search={path === step.to ? true : undefined}
                replace={path === step.to}
                onClick={() => setHelpOpen(false)}
                className="block rounded-xl p-2.5 transition-colors hover:bg-primary/5"
              >
                <span className="flex items-center justify-between gap-2 text-xs font-semibold">
                  {step.title}
                  <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-primary" />
                </span>
                <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">
                  {step.text}
                </span>
              </Link>
            ))}
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}
