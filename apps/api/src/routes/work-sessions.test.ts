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
import { tasks, workSessions } from "@open-sunsama/database";
import { workSessionsRouter } from "./work-sessions.js";

const USER = "b1593d7c-102c-49df-8fa8-5e5fc70abe03";
const TASK = "8d796a75-0c5f-47b3-8eb9-792663fbbdba";
const SESSION = "caa78217-e962-4a26-bb47-4cf54d722c3c";
const OTHER = "ab171e4e-c46d-4f52-a811-e4863a584ee7";
const app = new Hono()
  .route("/work-sessions", workSessionsRouter)
  .onError(errorHandler);
let session: Record<string, unknown> | null;
let task: Record<string, unknown>;
let destination: Record<string, unknown> | null;
let writes: { table: unknown; fields: Record<string, unknown> }[];
let predicates: SQL[];
let fail: boolean;
const request = (
  durationSeconds = 3600,
  token = signToken(USER),
  taskId?: string
) =>
  app.request(`/work-sessions/${SESSION}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ durationSeconds, taskId }),
  });

beforeEach(() => {
  vi.clearAllMocks();
  fail = false;
  writes = [];
  predicates = [];
  session = {
    id: SESSION,
    userId: USER,
    taskId: TASK,
    startedAt: new Date("2026-12-06T07:00:00Z"),
    endedAt: new Date("2026-12-06T09:00:00Z"),
  };
  task = {
    id: TASK,
    userId: USER,
    actualMins: 150,
    timerAccumulatedSeconds: 9000,
    timerStartedAt: null,
    scheduledDate: "2026-12-06",
  };
  destination = {
    ...task,
    id: OTHER,
    actualMins: 0,
    timerAccumulatedSeconds: 0,
  };
  const tx = {
    execute: vi.fn(),
    select: () => ({
      from: (table: unknown) => ({
        where: (predicate: SQL) => {
          predicates.push(predicate);
          return {
            limit: async () =>
              table === workSessions
                ? session
                  ? [session]
                  : []
                : new PgDialect().sqlToQuery(predicate).params.includes(OTHER)
                  ? destination
                    ? [destination]
                    : []
                  : [task],
          };
        },
      }),
    }),
    update: (table: unknown) => ({
      set: (fields: Record<string, unknown>) => ({
        where: (predicate: SQL) => {
          predicates.push(predicate);
          if (fail) throw Error("save failed");
          writes.push({ table, fields });
          const base = new PgDialect()
            .sqlToQuery(predicate)
            .params.includes(OTHER)
            ? destination
            : task;
          return { returning: async () => [{ ...base, ...fields }] };
        },
      }),
    }),
  };
  mocks.getDb.mockReturnValue({
    transaction: (run: (db: unknown) => unknown) => run(tx),
  });
});

describe("editing a recorded focus run", () => {
  it("moves one run to the correct occurrence and conserves the combined total", async () => {
    expect((await request(7200, signToken(USER), OTHER)).status).toBe(200);
    expect(writes).toHaveLength(3);
    expect(writes[0]?.fields).toMatchObject({
      taskId: OTHER,
      endedAt: session!.endedAt,
    });
    expect(writes[1]?.fields).toMatchObject({
      actualMins: 30,
      timerAccumulatedSeconds: 1800,
    });
    expect(writes[2]?.fields).toMatchObject({
      actualMins: 120,
      timerAccumulatedSeconds: 7200,
    });
    expect(
      Number(writes[1]?.fields.timerAccumulatedSeconds) +
        Number(writes[2]?.fields.timerAccumulatedSeconds)
    ).toBe(9000);
  });
  it("cannot move a run to another user's task", async () => {
    destination = null;
    expect((await request(7200, signToken(USER), OTHER)).status).toBe(404);
    expect(writes).toHaveLength(0);
  });
  it("cannot move time into an active occurrence", async () => {
    destination!.timerStartedAt = new Date();
    expect((await request(7200, signToken(USER), OTHER)).status).toBe(400);
    expect(writes).toHaveLength(0);
  });
  it("rejects extensions that overlap another run", async () => {
    expect((await request(7500)).status).toBe(400);
    expect(writes).toHaveLength(0);
  });
  it("rejects a duration that ends in the future", async () => {
    session!.startedAt = new Date();
    session!.endedAt = new Date();
    expect((await request()).status).toBe(400);
    expect(writes).toHaveLength(0);
  });
  it("updates the selected run and its task total together, scoped to the owner", async () => {
    const response = await request();
    expect(response.status).toBe(200);
    expect(writes).toHaveLength(2);
    expect(writes[0]).toEqual({
      table: workSessions,
      fields: { endedAt: new Date("2026-12-06T08:00:00Z") },
    });
    expect(writes[1]?.table).toBe(tasks);
    expect(writes[1]?.fields).toMatchObject({
      actualMins: 90,
      timerAccumulatedSeconds: 5400,
    });
    for (const predicate of predicates)
      expect(new PgDialect().sqlToQuery(predicate).params).toContain(USER);
    expect(mocks.publishEvent).toHaveBeenCalledWith(
      USER,
      "task:updated",
      expect.objectContaining({ taskId: TASK })
    );
  });
  it("cannot edit another user's session", async () => {
    session = null;
    expect((await request()).status).toBe(404);
    expect(writes).toHaveLength(0);
  });
  it("requires pausing a running task", async () => {
    task.timerStartedAt = new Date();
    expect((await request()).status).toBe(400);
    expect(writes).toHaveLength(0);
  });
  it("requires authentication and rejects negative durations", async () => {
    expect((await request(3600, "")).status).toBe(401);
    expect((await request(-1)).status).toBe(400);
    expect(writes).toHaveLength(0);
  });
  it("does not publish success if saving fails", async () => {
    fail = true;
    expect((await request()).status).toBe(500);
    expect(mocks.publishEvent).not.toHaveBeenCalled();
  });
});
