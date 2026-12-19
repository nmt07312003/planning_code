import * as React from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import {
  BarChart3,
  ClipboardPenLine,
  Calendar,
  CheckSquare,
  LayoutDashboard,
  Library,
  Flame,
  Map,
  Monitor,
  Moon,
  Search,
  Settings,
  Sun,
  Timer,
} from "lucide-react";
import { useTheme } from "@/hooks/useTheme";
import type { ThemeMode } from "@/lib/themes";
import { useIdeaBoards } from "@/hooks/useIdeas";
import { useSearch } from "@/hooks/useSearch";
import { useAuth } from "@/hooks/useAuth";
import { prefetchCommandPalette } from "@/components/command-palette/command-palette.lazy";
import { cn, getAvatarUrl } from "@/lib/utils";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui";
import { UserMenu } from "./header";
import { StickerArt } from "@/components/stickers";

export const APP_NAME = "Life Planner";

const itemClass =
  "flex w-full items-center gap-2.5 rounded-lg px-2 py-1 text-[14px] font-medium text-sidebar-muted transition-colors hover:bg-sidebar-hover hover:text-sidebar-foreground";
const activeClass = "bg-sidebar-active text-sidebar-foreground shadow-sm";

/** Soft colored chip behind each nav icon. */
const CHIP: Record<string, string> = {
  violet: "bg-pastel-violet text-pastel-violet-fg",
  sky: "bg-pastel-sky text-pastel-sky-fg",
  mint: "bg-pastel-mint text-pastel-mint-fg",
  peach: "bg-pastel-peach text-pastel-peach-fg",
  rose: "bg-pastel-rose text-pastel-rose-fg",
  lemon: "bg-pastel-lemon text-pastel-lemon-fg",
};

function NavIcon({
  icon: Icon,
  tone,
}: {
  icon: React.ElementType;
  tone: keyof typeof CHIP;
}) {
  return (
    <span
      className={cn(
        "relative flex h-8 w-8 shrink-0 items-center justify-center rounded-[11px] border border-white/50 shadow-[0_2px_0_rgb(0_0_0/0.08)] transition-transform duration-200 hover:-rotate-6 motion-reduce:transform-none dark:border-white/15",
        CHIP[tone]
      )}
    >
      <span
        aria-hidden="true"
        className="absolute left-1 top-1 h-0.5 w-2 rounded-full bg-white/60"
      />
      <Icon
        className="h-[18px] w-[18px]"
        strokeWidth={2}
        fill="currentColor"
        fillOpacity={0.1}
      />
    </span>
  );
}

const THEME_OPTIONS: {
  mode: ThemeMode;
  label: string;
  icon: React.ElementType;
}[] = [
  { mode: "light", label: "Light", icon: Sun },
  { mode: "dark", label: "Dark", icon: Moon },
  { mode: "system", label: "Auto", icon: Monitor },
];

function ThemeToggle() {
  const { themeMode, setThemeMode } = useTheme();
  return (
    <div
      role="radiogroup"
      aria-label="Appearance"
      className="flex items-center gap-0.5 rounded-lg border border-sidebar-border p-0.5"
    >
      {THEME_OPTIONS.map(({ mode, label, icon: Icon }) => (
        <button
          key={mode}
          type="button"
          role="radio"
          aria-checked={themeMode === mode}
          aria-label={label}
          title={label}
          onClick={() => setThemeMode(mode)}
          className={cn(
            "flex h-11 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-md text-sidebar-muted transition-colors hover:text-sidebar-foreground",
            themeMode === mode &&
              "bg-sidebar-active text-sidebar-foreground shadow-sm"
          )}
        >
          <Icon className="h-3.5 w-3.5" />
          <span className="text-xs">{label}</span>
        </button>
      ))}
    </div>
  );
}

/**
 * Desktop left sidebar: app nav, the user's projects (idea boards) and
 * settings. Hidden below lg, where the mobile bottom nav takes over.
 */
export function Sidebar() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { openSearch } = useSearch();
  const { user } = useAuth();
  const { data: boards } = useIdeaBoards();

  const isActive = (href: string) =>
    href === "/app/dashboard"
      ? pathname === "/app/dashboard" ||
        pathname === "/app" ||
        pathname === "/app/"
      : pathname.startsWith(href);

  const nav: {
    href: string;
    label: string;
    icon: React.ElementType;
    tone: keyof typeof CHIP;
  }[] = [
    {
      href: "/app/dashboard",
      label: "Overview",
      icon: LayoutDashboard,
      tone: "violet",
    },
    {
      href: "/app/calendar",
      label: "Calendar",
      icon: Calendar,
      tone: "sky",
    },
    {
      href: "/app/board",
      label: "Task board",
      icon: CheckSquare,
      tone: "mint",
    },
    {
      href: "/app/activities",
      label: "Task library",
      icon: Library,
      tone: "peach",
    },
    { href: "/app/ideas", label: "Roadmap", icon: Map, tone: "lemon" },
  ];

  return (
    <aside className="hidden min-h-0 overflow-y-auto lg:flex w-[208px] shrink-0 flex-col bg-sidebar px-3 pb-3 pt-4 text-sidebar-foreground">
      <Link
        to="/app/dashboard"
        className="mb-3 flex shrink-0 items-center gap-2 px-2"
      >
        <StickerArt name="bunny" size={32} tilt={-8} />
        <span className="text-[19px] font-bold tracking-tight">{APP_NAME}</span>
      </Link>

      <button
        type="button"
        onClick={() => {
          void prefetchCommandPalette();
          openSearch();
        }}
        onMouseEnter={() => void prefetchCommandPalette()}
        className="mb-3 flex items-center gap-2 rounded-lg border border-sidebar-border px-3 py-1.5 text-[13px] text-sidebar-muted transition-colors hover:text-sidebar-foreground"
      >
        <Search className="h-3.5 w-3.5" />
        Search
        <kbd className="ml-auto rounded border border-sidebar-border px-1.5 text-[10px] font-medium">
          {typeof navigator !== "undefined" && /Mac/.test(navigator.platform)
            ? "⌘K"
            : "Ctrl K"}
        </kbd>
      </button>

      <nav className="flex shrink-0 flex-col gap-0.5">
        {nav.map(({ href, label, icon, tone }) => (
          <Link
            key={href}
            to={href}
            search={pathname === href ? true : undefined}
            replace={pathname === href}
            className={cn(itemClass, isActive(href) && activeClass)}
          >
            <NavIcon icon={icon} tone={tone} />
            {label}
          </Link>
        ))}
        <Link
          to="/app/focus"
          className={cn(
            itemClass,
            pathname.startsWith("/app/focus") && activeClass
          )}
        >
          <NavIcon icon={Timer} tone="rose" /> Focus
        </Link>
        <Link
          to="/app/analytics"
          className={cn(itemClass, isActive("/app/analytics") && activeClass)}
        >
          <NavIcon icon={BarChart3} tone="sky" />
          Statistics
        </Link>
        <Link
          to="/app/streaks"
          className={cn(itemClass, isActive("/app/streaks") && activeClass)}
        >
          <NavIcon icon={Flame} tone="peach" />
          Streaks
        </Link>
        <Link
          to="/app/review"
          className={cn(itemClass, isActive("/app/review") && activeClass)}
        >
          <NavIcon icon={ClipboardPenLine} tone="violet" />
          <span className="min-w-0">Daily review</span>
        </Link>
        <Link
          to="/app/nbteaa"
          className={cn(itemClass, isActive("/app/nbteaa") && activeClass)}
        >
          <span
            className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-pastel-mint text-lg"
            aria-hidden="true"
          >
            🌱
          </span>
          For nbteaa
        </Link>
      </nav>

      <div className="mt-4 shrink-0 px-3 text-[11px] font-semibold uppercase tracking-wider text-sidebar-muted">
        Projects
      </div>
      <div className="mt-2 flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto">
        {(boards ?? []).map((b) => (
          <Link
            key={b.id}
            to="/app/ideas"
            search={{ board: b.id }}
            className="flex items-center gap-3 rounded-lg px-3 py-1.5 text-[14px] text-sidebar-foreground/90 transition-colors hover:bg-sidebar-hover"
          >
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: b.color }}
            />
            <span className="truncate">{b.name}</span>
          </Link>
        ))}
        {boards && boards.length === 0 && (
          <Link
            to="/app/ideas"
            className="px-3 py-1.5 text-[13px] text-sidebar-muted hover:text-sidebar-foreground"
          >
            + New project
          </Link>
        )}
      </div>

      <div className="mt-3 flex shrink-0 flex-col gap-1">
        <ThemeToggle />
        <Link
          to="/app/settings"
          className={cn(itemClass, isActive("/app/settings") && activeClass)}
        >
          <NavIcon icon={Settings} tone="violet" />
          Settings
        </Link>
        <UserMenu
          align="start"
          trigger={
            <button
              type="button"
              className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-sidebar-hover"
            >
              <Avatar className="h-7 w-7">
                <AvatarImage
                  src={getAvatarUrl(user?.avatarUrl)}
                  alt={user?.name ?? "User"}
                />
                <AvatarFallback className="text-[10px]">
                  {(user?.name ?? user?.email ?? "U").charAt(0).toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-medium">
                  {user?.name ?? "User"}
                </span>
                <span className="block truncate text-[11px] text-sidebar-muted">
                  {user?.email}
                </span>
              </span>
            </button>
          }
        />
      </div>
    </aside>
  );
}
