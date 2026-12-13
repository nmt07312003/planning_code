import { z } from "zod";

const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const date = new Date(`${value}T00:00:00Z`);
    return (
      Number.isFinite(date.getTime()) &&
      date.toISOString().slice(0, 10) === value
    );
  }, "Ngày không hợp lệ");

export const journey30Schema = z
  .object({
    title: z.string().trim().min(1).max(100),
    startDate: day,
    durationDays: z.number().int().min(30).max(3650).optional(),
    checkedDates: z.array(day).max(3650),
  })
  .superRefine((journey, ctx) => {
    const start = Date.parse(`${journey.startDate}T00:00:00Z`);
    if (
      new Set(journey.checkedDates).size !== journey.checkedDates.length ||
      journey.checkedDates.some((date) => {
        const offset = (Date.parse(`${date}T00:00:00Z`) - start) / 86400000;
        return offset < 0 || offset >= (journey.durationDays ?? 30);
      })
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["checkedDates"],
        message:
          "Chỉ đánh dấu ngày trong thời hạn hành trình, không trùng ngày",
      });
    }
  });

export const journeys30Schema = z
  .array(journey30Schema.and(z.object({ id: z.string().min(1).max(64) })))
  .max(30)
  .refine(
    (items) => new Set(items.map((item) => item.id)).size === items.length,
    {
      message: "Mỗi hành trình cần mã riêng",
    }
  );
