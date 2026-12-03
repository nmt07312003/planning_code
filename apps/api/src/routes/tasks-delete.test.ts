import { beforeEach, describe, expect, it, vi } from "vitest";
import { Hono } from "hono";
import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";
import { signToken } from "../lib/jwt.js";
import { errorHandler } from "../middleware/error.js";

const mocks = vi.hoisted(() => ({ getDb: vi.fn(), publishEvent: vi.fn() }));
vi.mock("@open-sunsama/database", async (original) => ({
  ...(await original<object>()),
  getDb: mocks.getDb,
}));
vi.mock("../lib/websocket/index.js", () => ({
  publishEvent: mocks.publishEvent,
}));
import { tasksRouter } from "./tasks.js";

const USER = "b1593d7c-102c-49df-8fa8-5e5fc70abe03";
const TASK = "8d796a75-0c5f-47b3-8eb9-792663fbbdba";
const app = new Hono().route("/tasks", tasksRouter).onError(errorHandler);
const request = (token = signToken(USER)) =>
  app.request(`/tasks/${TASK}`, {
    method: "DELETE",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
let existing: unknown[];
let predicates: SQL[];
let deleted: unknown[];
let failTaskDelete: boolean;
const transaction = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  existing = [{ id: TASK, userId: USER, scheduledDate: "2026-12-07" }];
  predicates = [];
  deleted = [];
  failTaskDelete = false;
  const tx = {
    select: () => ({
      from: () => ({
        where: (predicate: SQL) => {
          predicates.push(predicate);
          return { limit: () => ({ for: async () => existing }) };
        },
      }),
    }),
    delete: (table: unknown) => ({
      where: async (predicate: SQL) => {
        predicates.push(predicate);
        if (failTaskDelete && deleted.length === 1)
          throw new Error("write failed");
        deleted.push(table);
      },
    }),
  };
  transaction.mockImplementation(async (operation) => operation(tx));
  mocks.getDb.mockReturnValue({ transaction });
});

describe("delete scheduled task", () => {
  it("removes linked blocks and the task in one transaction scoped to the owner", async () => {
    const { tasks, timeBlocks } = await import("@open-sunsama/database");
    expect((await request()).status).toBe(200);
    expect(transaction).toHaveBeenCalledTimes(1);
    expect(deleted).toEqual([timeBlocks, tasks]);
    for (const predicate of predicates) {
      const query = new PgDialect().sqlToQuery(predicate);
      expect(query.params).toEqual(expect.arrayContaining([USER, TASK]));
      expect(query.sql).toContain('"user_id" =');
    }
    expect(mocks.publishEvent).toHaveBeenCalledWith(USER, "task:deleted", {
      taskId: TASK,
      scheduledDate: "2026-12-07",
    });
  });
  it("rejects another user's missing task without deleting any blocks", async () => {
    existing = [];
    expect((await request()).status).toBe(404);
    expect(deleted).toEqual([]);
    expect(mocks.publishEvent).not.toHaveBeenCalled();
  });
  it("does not publish success when the transaction fails", async () => {
    failTaskDelete = true;
    expect((await request()).status).toBe(500);
    expect(mocks.publishEvent).not.toHaveBeenCalled();
  });
  it("requires authentication", async () => {
    expect((await request("")).status).toBe(401);
    expect(transaction).not.toHaveBeenCalled();
  });
});
