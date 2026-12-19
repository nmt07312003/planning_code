import { z } from "zod";

export const streakGroupsSchema = z
  .array(
    z.object({
      id: z.string().min(1).max(64),
      title: z.string().trim().min(1).max(100),
      activityIds: z
        .array(z.string().min(1).max(64))
        .min(1)
        .max(200)
        .refine(
          (ids) => new Set(ids).size === ids.length,
          "Select each activity only once."
        ),
      dailyTarget: z.number().int().min(1).max(20).default(1),
      weekdays: z
        .array(z.number().int().min(0).max(6))
        .min(1)
        .max(7)
        .refine(
          (days) => new Set(days).size === days.length,
          "Select each day only once."
        )
        .default([0, 1, 2, 3, 4, 5, 6]),
      enabled: z.boolean().default(true),
      icon: z
        .string()
        .regex(/^[A-Za-z0-9]{1,40}$/)
        .optional(),
      color: z
        .string()
        .regex(/^#[0-9a-fA-F]{6}$/)
        .optional(),
    })
  )
  .max(50)
  .refine(
    (groups) => new Set(groups.map((group) => group.id)).size === groups.length,
    "Each group needs a unique ID."
  );
