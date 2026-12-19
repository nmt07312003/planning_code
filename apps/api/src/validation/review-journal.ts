import { z } from "zod";
import { dateSchema } from "@open-sunsama/utils";
const reviewDateSchema = dateSchema.refine((value) => {
  const date = new Date(`${value}T00:00:00Z`);
  return (
    Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}, "Invalid date.");

const reviewEntrySchema = z
  .object({
    kind: z.enum(["task", "streak", "roadmap"]),
    sourceId: z.string().min(1).max(100),
    date: reviewDateSchema,
    title: z.string().trim().min(1).max(200),
    context: z.string().max(300),
    boardId: z.string().min(1).max(64).optional(),
    capturedAt: z.iso.datetime({ offset: true }),
    reason: z.string().trim().max(1000).optional(),
    nextStep: z.string().trim().max(1000).optional(),
    reviewedAt: z.iso.datetime({ offset: true }).optional(),
    streakRestoredAt: z.iso.datetime({ offset: true }).optional(),
    deletedAt: z.iso.datetime({ offset: true }).optional(),
  })
  .refine(
    (entry) => !entry.reviewedAt || !!entry.reason?.trim(),
    "Enter a reason before marking this item as reviewed."
  )
  .refine(
    (entry) =>
      !entry.streakRestoredAt ||
      (entry.kind === "streak" && !!entry.reviewedAt && !!entry.reason?.trim()),
    "Record a reason before restoring a streak."
  );

export const reviewJournalSchema = z.object({
  entries: z
    .array(reviewEntrySchema)
    .max(1000)
    .refine(
      (entries) =>
        new Set(entries.map((e) => `${e.kind}:${e.sourceId}:${e.date}`))
          .size === entries.length,
      "Only one review per item per day is allowed."
    ),
  roadmapDates: z
    .record(z.string().min(1).max(64), reviewDateSchema)
    .refine(
      (dates) => Object.keys(dates).length <= 2000,
      "You can have up to 2,000 roadmap milestones."
    ),
});
