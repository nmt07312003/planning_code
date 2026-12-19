import { differenceInCalendarDays, parseISO } from "date-fns";
import type {
  GardenPlant,
  GardenHarvest,
  GardenPlantKind,
  PersonalGarden,
  GardenTask,
  TaskFilterInput,
} from "@open-sunsama/types";
import { calendarDay, shiftDay } from "./planning-streak";

export type DeletedGardenPlant =
  | { source: "active"; plant: GardenPlant }
  | { source: "harvest"; plant: GardenHarvest };

export function deleteGardenPlant(
  garden: PersonalGarden,
  target: DeletedGardenPlant
) {
  if (target.source === "active") {
    if (garden.activePlant?.id !== target.plant.id)
      throw new Error("The current plant has changed. Check it and try again.");
    return {
      garden: { ...garden, activePlant: null },
      deleted: {
        source: "active",
        plant: garden.activePlant,
      } as DeletedGardenPlant,
    };
  }
  const plant = garden.harvests.find((item) => item.id === target.plant.id);
  if (!plant) throw new Error("This plant is no longer in your memory garden.");
  return {
    garden: {
      ...garden,
      harvests: garden.harvests.filter((item) => item.id !== plant.id),
    },
    deleted: { source: "harvest", plant } as DeletedGardenPlant,
  };
}

export function restoreGardenPlant(
  garden: PersonalGarden,
  deleted: DeletedGardenPlant
): PersonalGarden {
  if (deleted.source === "active") {
    if (garden.activePlant)
      throw new Error(
        "You’re growing another plant. Remove it before restoring your previous plant."
      );
    return { ...garden, activePlant: deleted.plant };
  }
  if (garden.harvests.some((item) => item.id === deleted.plant.id))
    return garden;
  if (garden.harvests.length >= 100)
    throw new Error("Your memory garden has reached its limit of 100 plants.");
  return { ...garden, harvests: [...garden.harvests, deleted.plant] };
}
export const GARDEN_PLANTS: Record<
  GardenPlantKind,
  {
    label: string;
    emoji: string;
    days: number;
    waterings: number;
    hint: string;
  }
> = {
  flower: {
    label: "Little flower",
    emoji: "🌼",
    days: 7,
    waterings: 15,
    hint: "Một mục tiêu ngắn, một chút dịu dàng.",
  },
  fruit: {
    label: "Apple tree",
    emoji: "🍎",
    days: 14,
    waterings: 35,
    hint: "Nuôi thói quen, chờ ngày hái quả.",
  },
  bonsai: {
    label: "Bonsai",
    emoji: "🌳",
    days: 21,
    waterings: 60,
    hint: "Chậm một chút, vững vàng hơn.",
  },
  custom: {
    label: "Custom",
    emoji: "🌱",
    days: 7,
    waterings: 15,
    hint: "Start with a seedling icon and choose your own goals.",
  },
};
export const DEFAULT_GARDEN: PersonalGarden = {
  dailyGoal: 1,
  dailyCap: 3,
  xpPerWater: 20,
  activePlant: null,
  harvests: [],
  tasks: [],
};
export function normalizeGarden(garden?: PersonalGarden): PersonalGarden {
  return {
    ...DEFAULT_GARDEN,
    ...garden,
    resetHour: 0,
    tasks: garden?.tasks ?? [],
  };
}
export function upsertGardenTask(
  garden: PersonalGarden,
  input: { id: string; title: string; scheduledDate: string; notes?: string },
  at: string
): PersonalGarden {
  const tasks = garden.tasks ?? [],
    existing = tasks.find((t) => t.id === input.id);
  if (!existing && tasks.length >= 5000)
    throw new Error("Your garden has reached its limit of 5,000 plans.");
  const next: GardenTask = {
    ...existing,
    ...input,
    title: input.title.trim(),
    createdAt: existing?.createdAt ?? at,
    completedAt: existing?.completedAt ?? null,
  };
  return {
    ...garden,
    tasks: existing
      ? tasks.map((t) => (t.id === input.id ? next : t))
      : [...tasks, next],
  };
}
export function gardenStats(
  plant: GardenPlant,
  tasks: Pick<GardenTask, "id" | "completedAt" | "deletedAt">[],
  now: Date,
  timeZone: string,
  settings: Pick<PersonalGarden, "dailyGoal" | "dailyCap" | "xpPerWater">
) {
  const today = calendarDay(now, timeZone),
    start = new Date(plant.plantedAt),
    dailyGoal = settings.dailyGoal,
    cap = settings.dailyCap ?? 3;
  const byDay = new Map<string, Set<string>>();
  for (const task of tasks) {
    if (!task.completedAt || task.deletedAt) continue;
    const at = new Date(task.completedAt);
    if (!Number.isFinite(at.getTime()) || at < start || at > now) continue;
    const day = calendarDay(at, timeZone);
    const ids = byDay.get(day) ?? new Set<string>();
    ids.add(task.id);
    byDay.set(day, ids);
  }
  const dates = [...byDay.keys()].sort(),
    careDates = new Set(
      dates.filter((day) => (byDay.get(day)?.size ?? 0) >= dailyGoal)
    );
  const waterings = dates.reduce(
      (sum, day) => sum + Math.min(cap, byDay.get(day)!.size),
      0
    ),
    todayWater = Math.min(cap, byDay.get(today)?.size ?? 0);
  const targetDays = plant.targetDays ?? GARDEN_PLANTS[plant.kind].days,
    targetWaterings =
      plant.targetWaterings ?? GARDEN_PLANTS[plant.kind].waterings;
  const progress = Math.min(
    1,
    waterings / targetWaterings,
    careDates.size / targetDays
  );
  let cursor = careDates.has(today) ? today : shiftDay(today, -1),
    streak = 0;
  while (careDates.has(cursor)) {
    streak++;
    cursor = shiftDay(cursor, -1);
  }
  const lastWater = dates.at(-1) ?? calendarDay(start, timeZone),
    dryDays = Math.max(
      0,
      differenceInCalendarDays(parseISO(today), parseISO(lastWater))
    );
  const moisture =
    todayWater >= dailyGoal
      ? 100
      : todayWater > 0
        ? 70
        : Math.max(10, (dates.length ? 85 : 70) - dryDays * 25);
  const stage =
    progress >= 1
      ? "Ready for the garden"
      : progress >= 0.8
        ? "In bloom"
        : progress >= 0.5
          ? "Growing"
          : progress >= 0.25
            ? "Young plant"
            : "Seedling";
  return {
    today,
    todayWater,
    waterings,
    careDays: careDates.size,
    progress,
    stage,
    streak,
    dryDays,
    moisture,
    ready: progress >= 1,
    xp: waterings * (settings.xpPerWater ?? 20),
    targetDays,
    targetWaterings,
  };
}
