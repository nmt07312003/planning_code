// Manual route tree for TanStack Router
// @ts-nocheck

import {
  createRootRoute,
  createRoute,
  redirect,
  Outlet,
  lazyRouteComponent,
} from "@tanstack/react-router";
import { Toaster } from "./components/ui/toaster";
import { plannerDate, plannerWeek } from "./lib/planner-search";

// Auth pages — these are the entry points for unauthenticated users, so we
// keep them eager. In-app sub-pages is split into its own chunk via lazyRouteComponent so the
// /app boot bundle stays small.
import LoginPage from "./routes/login";
import AppLayout from "./routes/app";

// Create root route
const rootRoute = createRootRoute({
  component: () => {
    return (
      <>
        <Outlet />
        <Toaster />
      </>
    );
  },
  notFoundComponent: () => {
    if (typeof window !== "undefined") window.location.replace("/");
    return null;
  },
});

// Create routes with proper parent relationships
const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  component: () => null,
  beforeLoad: () => {
    const token = localStorage.getItem("open_sunsama_token");
    throw redirect({ to: token ? "/app" : "/login" });
  },
});

const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/login",
  component: LoginPage,
});

const registerRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/register",
  beforeLoad: () => {
    throw redirect({ to: "/login" });
  },
});

// OAuth consent for MCP connectors (Claude, ChatGPT, ...). Top-level so it
// works whether or not the visitor is signed in yet.
const oauthConsentRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/oauth/consent",
  component: lazyRouteComponent(() => import("./routes/oauth-consent")),
});

const forgotPasswordRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/forgot-password",
  component: lazyRouteComponent(() => import("./routes/forgot-password")),
});

const resetPasswordRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/reset-password",
  component: lazyRouteComponent(() => import("./routes/reset-password")),
  validateSearch: (search: Record<string, unknown>) => {
    return {
      token: typeof search.token === "string" ? search.token : "",
    };
  },
});

const appRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/app",
  component: AppLayout,
  beforeLoad: () => {
    const token = localStorage.getItem("open_sunsama_token");
    if (!token) {
      throw redirect({ to: "/login" });
    }
  },
});

const appIndexRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/",
  component: lazyRouteComponent(() => import("./routes/app/index")),
});

const appCalendarRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/calendar",
  component: lazyRouteComponent(() => import("./routes/app/calendar")),
  // `?date=YYYY-MM-DD` opens the calendar on that day (command-palette event
  // results jump here).
  validateSearch: (search: Record<string, unknown>): { date?: string } => ({
    date: plannerDate(search.date),
  }),
});

const appDashboardRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/dashboard",
  component: lazyRouteComponent(() => import("./routes/app/dashboard")),
  validateSearch: (search: Record<string, unknown>): { week?: number } => ({
    week: plannerWeek(search.week),
  }),
});

const appAnalyticsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/analytics",
  component: lazyRouteComponent(() => import("./routes/app/analytics")),
  validateSearch: (
    search: Record<string, unknown>
  ): { date?: string; period?: "past" | "week" | "next" } => ({
    date: plannerDate(search.date),
    period:
      search.period === "week" || search.period === "next"
        ? search.period
        : "past",
  }),
});

const appActivitiesRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/activities",
  component: lazyRouteComponent(() => import("./routes/app/activities")),
});

const appReviewRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/review",
  component: lazyRouteComponent(() => import("./routes/app/review")),
  validateSearch: (
    search: Record<string, unknown>
  ): {
    date?: string;
    kind?: "task" | "streak" | "roadmap";
    status?: "pending" | "reviewed" | "all";
    item?: string;
  } => ({
    date: plannerDate(search.date),
    kind:
      search.kind === "task" ||
      search.kind === "streak" ||
      search.kind === "roadmap"
        ? search.kind
        : undefined,
    status:
      search.status === "pending" ||
      search.status === "reviewed" ||
      search.status === "all"
        ? search.status
        : undefined,
    item:
      typeof search.item === "string" ? search.item.slice(0, 230) : undefined,
  }),
});

const appStreaksRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/streaks",
  component: lazyRouteComponent(() => import("./routes/app/streaks")),
});

const appPersonalGardenRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/nbteaa",
  component: lazyRouteComponent(() => import("./routes/app/nbteaa")),
});

const appBoardRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/board",
  component: lazyRouteComponent(() => import("./routes/app/board")),
  validateSearch: (
    search: Record<string, unknown>
  ): { date?: string; view?: "day" | "board"; q?: string } => ({
    date: plannerDate(search.date),
    view:
      search.view === "day" || search.view === "board"
        ? search.view
        : undefined,
    q: typeof search.q === "string" ? search.q.slice(0, 200) : undefined,
  }),
});

const appSettingsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/settings",
  component: lazyRouteComponent(() => import("./routes/app/settings")),
  validateSearch: (
    search: Record<string, unknown>
  ): { tab?: string; calendar?: string; provider?: string } => {
    return {
      tab: typeof search.tab === "string" ? search.tab : undefined,
      calendar:
        typeof search.calendar === "string" ? search.calendar : undefined,
      provider:
        typeof search.provider === "string" ? search.provider : undefined,
    };
  },
});

const appTasksListRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/tasks",
  component: lazyRouteComponent(() => import("./routes/app/tasks")),
  // `?backlog=1` opens the mobile backlog sheet on arrival (used by the
  // mobile "More → Backlog" entry).
  validateSearch: (search: Record<string, unknown>): { backlog?: string } => ({
    // Coerce regardless of type — TanStack parses `?backlog=1` as the number 1.
    backlog: search.backlog != null ? String(search.backlog) : undefined,
  }),
});

const appFocusIndexRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/focus",
  component: lazyRouteComponent(() => import("./routes/app/focus")),
  validateSearch: (
    search: Record<string, unknown>
  ): { date?: string; task?: string } => ({
    date: plannerDate(search.date),
    task: typeof search.task === "string" ? search.task : undefined,
  }),
});

const appFocusRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/focus/$taskId",
  component: lazyRouteComponent(() => import("./routes/app/focus.$taskId")),
});

const appFocusCompleteRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/focus/complete",
  component: lazyRouteComponent(() => import("./routes/app/focus.complete")),
});

const appMoreRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/more",
  component: lazyRouteComponent(() => import("./routes/app/more")),
});

const appRoutinesRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/routines",
  component: lazyRouteComponent(() => import("./routes/app/routines")),
});

const appIdeasRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/ideas",
  component: lazyRouteComponent(() => import("./routes/app/ideas")),
  // `?board=&idea=` opens a specific card — used by the command palette to
  // jump straight to an idea from anywhere in the app.
  validateSearch: (
    search: Record<string, unknown>
  ): { board?: string; idea?: string } => ({
    board: typeof search.board === "string" ? search.board : undefined,
    idea: typeof search.idea === "string" ? search.idea : undefined,
  }),
});

// Build the route tree
const routeTree = rootRoute.addChildren([
  indexRoute,
  loginRoute,
  registerRoute,
  oauthConsentRoute,
  forgotPasswordRoute,
  resetPasswordRoute,
  appRoute.addChildren([
    appIndexRoute,
    appDashboardRoute,
    appAnalyticsRoute,
    appActivitiesRoute,
    appStreaksRoute,
    appReviewRoute,
    appPersonalGardenRoute,
    appBoardRoute,
    appCalendarRoute,
    appSettingsRoute,
    appTasksListRoute,
    appFocusIndexRoute,
    appFocusRoute,
    appFocusCompleteRoute,
    appMoreRoute,
    appRoutinesRoute,
    appIdeasRoute,
  ]),
]);

export { routeTree };
