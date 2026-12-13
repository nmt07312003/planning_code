import { z } from "zod";
import { dateSchema } from "@open-sunsama/utils";
const reviewDateSchema = dateSchema.refine((value) => {
  const date = new Date(`${value}T00:00:00Z`);
  return (
    Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}, "Ngày không hợp lệ.");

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
    "Cần ghi lý do trước khi đánh dấu đã giải trình."
  )
  .refine(
    (entry) =>
      !entry.streakRestoredAt ||
      (entry.kind === "streak" && !!entry.reviewedAt && !!entry.reason?.trim()),
    "Chỉ khôi phục chuỗi sau khi đã ghi giải trình."
  );

export const reviewJournalSchema = z.object({
  entries: z
    .array(reviewEntrySchema)
    .max(1000)
    .refine(
      (entries) =>
        new Set(entries.map((e) => `${e.kind}:${e.sourceId}:${e.date}`))
          .size === entries.length,
      "Mỗi việc/ngày chỉ có một bản giải trình."
    ),
  roadmapDates: z
    .record(z.string().min(1).max(64), reviewDateSchema)
    .refine(
      (dates) => Object.keys(dates).length <= 2000,
      "Tối đa 2000 mốc lộ trình."
    ),
});
