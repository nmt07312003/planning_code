import * as React from "react";
import { format } from "date-fns";
import { Link, useRouterState } from "@tanstack/react-router";
import {
  BarChart3,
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
import { useTasks } from "@/hooks/useTasks";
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
  { mode: "light", label: "Sáng", icon: Sun },
  { mode: "dark", label: "Tối", icon: Moon },
  { mode: "system", label: "Tự động", icon: Monitor },
];

function ThemeToggle() {
  const { themeMode, setThemeMode } = useTheme();
  return (
    <div
      role="radiogroup"
      aria-label="Giao diện"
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
  const today = format(new Date(), "yyyy-MM-dd");
  const { data: todayTasks } = useTasks({ scheduledDate: today });
  const { data: boards } = useIdeaBoards();

  // Focus mode needs a task: the first open task for today.
  const focusTask = todayTasks?.find((t) => !t.completedAt);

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
      label: "Tổng quan",
      icon: LayoutDashboard,
      tone: "violet",
    },
    {
      href: "/app/calendar",
      label: "Lịch chi tiết",
      icon: Calendar,
      tone: "sky",
    },
    {
      href: "/app/board",
      label: "Bảng công việc",
      icon: CheckSquare,
      tone: "mint",
    },
    {
      href: "/app/activities",
      label: "Thư viện việc",
      icon: Library,
      tone: "peach",
    },
    { href: "/app/ideas", label: "Lộ trình", icon: Map, tone: "lemon" },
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
        Tìm kiếm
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
        {focusTask ? (
          <Link
            to="/app/focus/$taskId"
            params={{ taskId: focusTask.id }}
            className={cn(
              itemClass,
              pathname.startsWith("/app/focus") && activeClass
            )}
          >
            <NavIcon icon={Timer} tone="rose" />
            Tập trung
          </Link>
        ) : (
          <Link
            to="/app/board"
            title="Thêm công việc cho hôm nay để bắt đầu tập trung"
            className={itemClass}
          >
            <NavIcon icon={Timer} tone="rose" />
            Tập trung
          </Link>
        )}
        <Link
          to="/app/analytics"
          className={cn(itemClass, isActive("/app/analytics") && activeClass)}
        >
          <NavIcon icon={BarChart3} tone="sky" />
          Thống kê
        </Link>
        <Link
          to="/app/streaks"
          className={cn(itemClass, isActive("/app/streaks") && activeClass)}
        >
          <NavIcon icon={Flame} tone="peach" />
          Giữ chuỗi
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
          Dành cho nbteaa
        </Link>
      </nav>

      <div className="mt-4 shrink-0 px-3 text-[11px] font-semibold uppercase tracking-wider text-sidebar-muted">
        Dự án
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
            + Dự án mới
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
          Cài đặt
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
                  alt={user?.name ?? "Người dùng"}
                />
                <AvatarFallback className="text-[10px]">
                  {(user?.name ?? user?.email ?? "U").charAt(0).toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-medium">
                  {user?.name ?? "Người dùng"}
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
