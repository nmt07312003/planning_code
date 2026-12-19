import { z } from "zod";

export const roadmapFileSchema = z.object({
  id: z.uuid(),
  filename: z.string().min(1).max(200),
  contentType: z.string().min(1).max(150),
  size: z
    .number()
    .int()
    .min(1)
    .max(10 * 1024 * 1024),
});
export const roadmapDetailsSchema = z
  .record(
    z.string().min(1).max(64),
    z.object({
      notes: z.string().max(20000),
      files: z
        .array(roadmapFileSchema)
        .max(20)
        .refine(
          (files) => new Set(files.map((file) => file.id)).size === files.length
        ),
    })
  )
  .refine(
    (items) => Object.keys(items).length <= 200,
    "You can have up to 200 sets of roadmap files"
  );
