import { z } from "zod";
import { dateSchema } from "@open-sunsama/utils";
import { isValid, parseISO } from "date-fns";
export const gardenPlantSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().trim().min(1).max(100),
  kind: z.enum(["flower", "fruit", "bonsai", "custom"]),
  plantedAt: z.iso.datetime(),
  imageId: z.uuid().nullable().optional(),
  targetDays: z.number().int().min(1).max(365).optional(),
  targetWaterings: z.number().int().min(1).max(10000).optional(),
});
export const gardenTaskSchema = z.object({
  id: z.string().min(1).max(64),
  title: z.string().trim().min(1).max(500),
  scheduledDate: dateSchema.refine(
    (value) => isValid(parseISO(value)),
    "Choose a valid date."
  ),
  notes: z.string().max(5000).optional(),
  createdAt: z.iso.datetime(),
  completedAt: z.iso.datetime().nullable(),
  deletedAt: z.iso.datetime().nullable().optional(),
});
export const personalGardenSchema = z
  .object({
    resetHour: z.union([z.literal(0), z.literal(4)]).optional(),
    dailyGoal: z.number().int().min(1).max(100),
    dailyCap: z.number().int().min(1).max(100).optional(),
    xpPerWater: z.number().int().min(1).max(1000).optional(),
    activePlant: gardenPlantSchema.nullable(),
    harvests: z
      .array(
        gardenPlantSchema.extend({
          harvestedAt: z.iso.datetime(),
          waterings: z.number().int().min(0),
          careDays: z.number().int().min(0),
          xp: z.number().int().min(0).optional(),
        })
      )
      .max(100),
    tasks: z.array(gardenTaskSchema).max(5000).optional(),
  })
  .refine((g) => (g.dailyCap ?? 3) >= g.dailyGoal, {
    message: "The watering limit must be at least as high as the daily target.",
    path: ["dailyCap"],
  });
