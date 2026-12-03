import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { uuidSchema } from "@open-sunsama/utils";
import { auth, requireScopes, type AuthVariables } from "../middleware/auth.js";
import { GardenImageStore } from "../lib/garden-images.js";
const store = new GardenImageStore();
const gardenRouter = new Hono<{ Variables: AuthVariables }>();
gardenRouter.use("*", auth);
gardenRouter.post(
  "/images",
  requireScopes("user:write"),
  bodyLimit({ maxSize: 800000 }),
  zValidator("json", z.object({ imageData: z.string().max(750000) })),
  async (c) => {
    const id = await store.save(c.get("userId"), c.req.valid("json").imageData);
    return c.json({ success: true, data: { id } }, 201);
  }
);
gardenRouter.get(
  "/images/:id",
  requireScopes("user:read"),
  zValidator("param", z.object({ id: uuidSchema })),
  async (c) => {
    c.header("Cache-Control", "private, no-store");
    c.header("X-Content-Type-Options", "nosniff");
    return c.json({
      success: true,
      data: {
        imageData: await store.read(c.get("userId"), c.req.valid("param").id),
      },
    });
  }
);
export { gardenRouter };
