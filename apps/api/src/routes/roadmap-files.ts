import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { ValidationError } from "@open-sunsama/utils";
import { auth, requireScopes, type AuthVariables } from "../middleware/auth.js";
import { RoadmapFileStore } from "../lib/roadmap-files.js";

const store = new RoadmapFileStore();
export const roadmapFilesRouter = new Hono<{ Variables: AuthVariables }>();
roadmapFilesRouter.use("*", auth);
roadmapFilesRouter.post(
  "/",
  requireScopes("user:write"),
  bodyLimit({ maxSize: 10 * 1024 * 1024 + 65536 }),
  async (c) => {
    const body = await c.req.parseBody();
    const file = body.file;
    if (!(file instanceof File))
      throw new ValidationError("Chọn một tệp để tải lên.");
    const data = await store.save(
      c.get("userId"),
      file.name,
      file.type,
      Buffer.from(await file.arrayBuffer())
    );
    return c.json({ success: true, data }, 201);
  }
);
roadmapFilesRouter.get(
  "/:id",
  requireScopes("user:read"),
  zValidator("param", z.object({ id: z.uuid() })),
  async (c) => {
    const { metadata, bytes } = await store.read(
      c.get("userId"),
      c.req.valid("param").id
    );
    c.header("Content-Type", metadata.contentType);
    c.header(
      "Content-Disposition",
      `attachment; filename*=UTF-8''${encodeURIComponent(metadata.filename)}`
    );
    c.header("X-Content-Type-Options", "nosniff");
    c.header("Cache-Control", "private, no-store");
    return c.body(new Uint8Array(bytes));
  }
);
roadmapFilesRouter.delete(
  "/:id",
  requireScopes("user:write"),
  zValidator("param", z.object({ id: z.uuid() })),
  async (c) => {
    await store.remove(c.get("userId"), c.req.valid("param").id);
    return c.json({ success: true });
  }
);
