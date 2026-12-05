import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Hono } from "hono";
import { signToken } from "../lib/jwt.js";
import { errorHandler } from "../middleware/error.js";
const mock = vi.hoisted(() => ({ getDb: vi.fn(), save: vi.fn(), remove: vi.fn(), s3: vi.fn(), insert: vi.fn(), owned: [] as unknown[] }));
vi.mock("@open-sunsama/database", async original => ({ ...await original<object>(), getDb: mock.getDb }));
vi.mock("../lib/roadmap-files.js", () => ({ RoadmapFileStore: class { save = mock.save; remove = mock.remove; } }));
vi.mock("../lib/s3.js", () => ({ uploadToS3: mock.s3, generateUniqueKey: vi.fn(), getS3Object: vi.fn(), deleteFromS3: vi.fn(), deleteFromS3ByUrl: vi.fn() }));
import { uploadsRouter } from "./uploads.js";
const USER = "b1593d7c-102c-49df-8fa8-5e5fc70abe03", TASK = "8d796a75-0c5f-47b3-8eb9-792663fbbdba", FILE = "6fbd6a41-0663-4f09-8ec3-96f0b38fe6d9";
const app = new Hono().route("/uploads", uploadsRouter).onError(errorHandler);
const request = (taskId = TASK) => {
  const form = new FormData(); form.set("taskId", taskId); form.set("file", new File(["Brief for this task"], "brief.txt", { type: "text/plain" }));
  return app.request("/uploads/attachments", { method: "POST", headers: { Authorization: `Bearer ${signToken(USER)}` }, body: form });
};
beforeEach(() => {
  vi.clearAllMocks(); vi.stubEnv("SINGLE_USER_MODE", "true"); mock.owned = [{ id: TASK }];
  mock.save.mockResolvedValue({ id: FILE, filename: "brief.txt", contentType: "text/plain", size: 19 }); mock.remove.mockResolvedValue(undefined);
  mock.insert.mockResolvedValue([{ id: "attachment", url: `/roadmap-files/${FILE}` }]);
  mock.getDb.mockReturnValue({ select: () => ({ from: () => ({ where: () => ({ limit: async () => mock.owned }) }) }), insert: () => ({ values: (value: unknown) => ({ returning: () => mock.insert(value) }) }) });
});
afterEach(() => vi.unstubAllEnvs());
describe("self-host task attachments", () => {
  it("stores a private local file linked to the task without an S3 account", async () => {
    const response = await request(); expect(response.status).toBe(201);
    expect(mock.s3).not.toHaveBeenCalled();
    expect(mock.save).toHaveBeenCalledWith(USER, "brief.txt", "text/plain", expect.any(Buffer));
    expect(mock.insert).toHaveBeenCalledWith(expect.objectContaining({ userId: USER, taskId: TASK, url: `/roadmap-files/${FILE}`, s3Key: `local-roadmap:${FILE}` }));
  });
  it("rejects another owner's or malformed task before writing any file", async () => {
    mock.owned = []; expect((await request()).status).toBe(404);
    expect((await request("not-a-task")).status).toBe(400); expect(mock.save).not.toHaveBeenCalled();
  });
  it("cleans a newly uploaded file when linking it fails", async () => {
    mock.insert.mockRejectedValueOnce(new Error("database unavailable")); expect((await request()).status).toBe(500);
    expect(mock.remove).toHaveBeenCalledWith(USER, FILE);
  });
});
