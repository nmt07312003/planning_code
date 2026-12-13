/**
 * User-related type definitions for Open Sunsama
 * @module @open-sunsama/types/user
 */

/**
 * User's display preferences for theme and font settings.
 * Stored as JSON in the database and synced across devices.
 */
export type HomeTabPreference = "board" | "tasks" | "calendar";

/**
 * Granularity of the calendar view.
 * - "day": single-day timeline (default)
 * - "3-day": three columns side-by-side, today + next two
 * - "week": seven-day week (Sun → Sat or Mon → Sun depending on
 *    `weekStartsOn`)
 * - "month": full-month grid with event chips
 */
export type CalendarViewMode = "day" | "3-day" | "week" | "month";

/**
 * User's display preferences for theme, font, and default home tab.
 * Stored as JSON in the database and synced across devices.
 */
/**
 * A reusable activity kept in the user's library. Adding it to a day
 * creates a normal task (a copy); the activity itself stays in the library.
 */
export interface LibraryActivity {
  id: string;
  title: string;
  estimatedMins?: number;
  /** Hex color, e.g. "#6366f1" */
  color?: string;
  /** lucide icon name from the activity icon picker, e.g. "BookOpen" */
  icon?: string;
  priority?: "P0" | "P1" | "P2" | "P3";
  notes?: string;
  /** Opt-in daily streak: a scheduled copy must be completed on its planned day. */
  streakEnabled?: boolean;
}

/** Several library activities contributing to the same habit streak. */
export interface StreakGroup {
  id: string;
  title: string;
  activityIds: string[];
  dailyTarget: number;
  /** JavaScript weekday numbers: Sunday=0, Monday=1, ... */
  weekdays: number[];
  enabled?: boolean;
  icon?: string;
  color?: string;
}

/** Manual check-ins, independent of tasks and habit streaks. */
export interface Journey30 {
  title: string;
  startDate: string;
  checkedDates: string[];
  /** Defaults to 30 for existing journeys; extending preserves checks and start date. */
  durationDays?: number;
}

export interface Journey30Entry extends Journey30 {
  id: string;
}

export type ReviewKind = "task" | "streak" | "roadmap";
/** Snapshot of a missed commitment; retained when its source is moved/deleted. */
export interface ReviewEntry {
  kind: ReviewKind;
  sourceId: string;
  date: string;
  title: string;
  context: string;
  boardId?: string;
  capturedAt: string;
  reason?: string;
  nextStep?: string;
  reviewedAt?: string;
  /** Explicit restoration after an explanation; never a task completion. */
  streakRestoredAt?: string;
  /** Recoverable removal from the review list; suppresses automatic recapture. */
  deletedAt?: string;
}
export interface ReviewJournal {
  entries: ReviewEntry[];
  /** Explicit completion dates for roadmap cards; undated cards are not late. */
  roadmapDates: Record<string, string>;
}

export interface RoadmapFile {
  id: string;
  filename: string;
  contentType: string;
  size: number;
}
export interface RoadmapDetails {
  notes: string;
  files: RoadmapFile[];
}

export type GardenPlantKind = "flower" | "fruit" | "bonsai" | "custom";
export interface GardenPlant {
  id: string;
  name: string;
  kind: GardenPlantKind;
  plantedAt: string;
  imageId?: string | null;
  targetDays?: number;
  targetWaterings?: number;
}
export interface GardenHarvest extends GardenPlant {
  harvestedAt: string;
  waterings: number;
  careDays: number;
  xp?: number;
}
/** Plans owned only by the nbteaa module; never normal planner tasks. */
export interface GardenTask {
  id: string;
  title: string;
  scheduledDate: string;
  notes?: string;
  createdAt: string;
  completedAt: string | null;
  deletedAt?: string | null;
}
export interface PersonalGarden {
  /** Legacy setting, ignored by the isolated module. */
  resetHour?: 0 | 4;
  dailyGoal: number;
  dailyCap?: number;
  xpPerWater?: number;
  tasks?: GardenTask[];
  activePlant: GardenPlant | null;
  harvests: GardenHarvest[];
}

export interface UserPreferences {
  /** Theme mode: light, dark, or follow system preference */
  themeMode: "light" | "dark" | "system";

  /** Color theme identifier (e.g., "default", "ocean", "forest") */
  colorTheme: string;

  /** Font family identifier (e.g., "geist", "system", "inter") */
  fontFamily: string;

  /** Work day start hour (0-23), defaults to 9 */
  workStartHour?: number;

  /** Work day end hour (0-23), defaults to 18 */
  workEndHour?: number;

  /** Default tab when visiting /app */
  homeTab?: HomeTabPreference;

  /** Default granularity of the /app/calendar view (defaults to "day") */
  calendarViewMode?: CalendarViewMode;

  /**
   * 0 = Sunday (US), 1 = Monday (most of the world). Used by the week
   * and month calendar views to know where to start the row.
   */
  weekStartsOn?: 0 | 1;

  /**
   * Where newly created tasks are inserted in a day's to-do list.
   * - "top": insert at the top of the list (default)
   * - "bottom": append to the bottom of the list
   *
   * Persisted in the database so the choice is remembered globally
   * across accounts, devices, and logins.
   */
  addTaskPosition?: "top" | "bottom";

  /**
   * Whether the calendar beside the board draws dotted "projected" blocks
   * for open tasks that have no time block yet. Defaults to true.
   */
  showProjectedTasks?: boolean;

  /**
   * Whether meetings the user declined stay on the calendar (faded and
   * struck through) or are hidden. Defaults to true.
   */
  showDeclinedEvents?: boolean;

  /** Whether the timezone was explicitly selected by the user */
  timezoneManuallySet?: boolean;

  /**
   * Whether the calendar shows when tasks were actually worked on (from
   * their timers) next to the planned time blocks. Defaults to true.
   */
  showActualTime?: boolean;

  /**
   * What the time total in each day's header shows, as in Sunsama's
   * workload counter: the planned time, or actual vs planned. Clicking the
   * total switches it. Defaults to "planned".
   */
  workloadCounter?: "planned" | "actual";

  /** Reusable activities ("Thư viện hoạt động"), max 200 */
  activityLibrary?: LibraryActivity[];
  /** Opt-in grouped streaks; independent of each activity's individual toggle. */
  streakGroups?: StreakGroup[];
  journey30?: Journey30;
  /** Multiple independent journeys. An empty array overrides the legacy singleton. */
  journeys30?: Journey30Entry[];
  reviewJournal?: ReviewJournal;
  /** Shared description and documents for each roadmap board. */
  roadmapDetails?: Record<string, RoadmapDetails>;
  /** Personal multi-day garden, separate from opt-in activity streaks. */
  personalGarden?: PersonalGarden;
}

/**
 * Represents a user in the Open Sunsama system.
 * Users are the primary entities that own tasks, time blocks, and API keys.
 */
export interface User {
  /** Unique identifier for the user (UUID format) */
  id: string;

  /** User's email address (unique, used for authentication) */
  email: string;

  /** User's display name (optional) */
  name: string | null;

  /** URL to the user's avatar image (optional) */
  avatarUrl: string | null;

  /** User's preferred timezone (IANA timezone identifier, e.g., "America/New_York") */
  timezone: string;

  /** Timestamp when the user account was created */
  createdAt: Date;

  /** Timestamp when the user account was last updated */
  updatedAt: Date;

  /** User's display preferences (theme, font, etc.) */
  preferences: UserPreferences | null;
}

/**
 * Input data required to create a new user account.
 * Used during the registration process.
 */
export interface CreateUserInput {
  /** User's email address (must be unique and valid) */
  email: string;

  /** User's password (will be hashed before storage) */
  password: string;

  /** Optional display name for the user */
  name?: string;
}

/**
 * Input data required for user authentication.
 * Used during the login process.
 */
export interface LoginInput {
  /** User's email address */
  email: string;

  /** User's password (plaintext, will be verified against stored hash) */
  password: string;
}

/**
 * Response returned after successful authentication.
 * Contains the authenticated user's data and a JWT token for subsequent requests.
 */
export interface AuthResponse {
  /** The authenticated user's data */
  user: User;

  /** JWT token for authenticating subsequent API requests */
  token: string;
}

/**
 * Input data for updating an existing user's profile.
 * All fields are optional; only provided fields will be updated.
 */
export interface UpdateUserInput {
  /** Updated display name */
  name?: string | null;

  /** Updated avatar URL */
  avatarUrl?: string | null;

  /** Updated timezone preference */
  timezone?: string;

  /** Identifies an automatic device sync versus an explicit profile choice */
  timezoneManuallySet?: boolean;

  /** Update user preferences */
  preferences?: UserPreferences;
}

/**
 * Input data for changing a user's password.
 * Requires the current password for verification.
 */
export interface ChangePasswordInput {
  /** User's current password for verification */
  currentPassword: string;

  /** New password to set */
  newPassword: string;
}

/**
 * Public user profile information.
 * A subset of User data safe for public display.
 */
export interface PublicUserProfile {
  /** Unique identifier for the user */
  id: string;

  /** User's display name */
  name: string | null;

  /** URL to the user's avatar image */
  avatarUrl: string | null;
}
