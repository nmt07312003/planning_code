import { beforeEach, describe, expect, it, vi } from "vitest";
import { Hono } from "hono";
import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";
import { signToken } from "../lib/jwt.js";
import { errorHandler } from "../middleware/error.js";
const mocks = vi.hoisted(() => ({ getDb: vi.fn() }));
vi.mock("@open-sunsama/database", async (original) => ({
  ...(await original<object>()),
  getDb: mocks.getDb,
}));
import { tasksRouter } from "./tasks.js";
import { timeBlocksRouter } from "./time-blocks.js";
const USER = "b1593d7c-102c-49df-8fa8-5e5fc70abe03";
const app = new Hono()
  .route("/tasks", tasksRouter)
  .route("/time-blocks", timeBlocksRouter)
  .onError(errorHandler);
const request = (path: string) =>
  app.request(path, {
    headers: { Authorization: `Bearer ${signToken(USER)}` },
  });
let results: unknown[][];
let queries: Array<{
  fields: Record<string, unknown>;
  predicate?: SQL;
  offset?: number;
  joins: number;
}>;
beforeEach(() => {
  vi.clearAllMocks();
  results = [];
  queries = [];
  mocks.getDb.mockReturnValue({
    select: (fields: Record<string, unknown> = {}) => {
      const query = { fields, joins: 0 } as (typeof queries)[number];
      queries.push(query);
      const chain = {
        from: () => chain,
        leftJoin: () => {
          query.joins++;
          return chain;
        },
        where: (predicate: SQL) => {
          query.predicate = predicate;
          return chain;
        },
        orderBy: () => chain,
        limit: () => chain,
        offset: (offset: number) => {
          query.offset = offset;
          return chain;
        },
        then: (resolve: (data: unknown[]) => unknown) =>
          Promise.resolve(results.shift() ?? []).then(resolve),
      };
      return chain;
    },
  });
});
const sql = (value: SQL) => new PgDialect().sqlToQuery(value);
async function listBody(response: Response) {
  return (await response.json()) as {
    data: Array<Record<string, unknown>>;
    meta: Record<string, number>;
  };
}
describe("schedule list routes", () => {
  it("gets task page totals in the main query and keeps subtasks and links", async () => {
    results = [
      [{ task: { id: "one", title: "Study" }, total: 7 }],
      [{ id: "sub", taskId: "one" }],
      [{ id: "link", taskId: "one" }],
    ];
    const response = await request(
      "/tasks?from=2026-12-07&to=2026-12-13&includeSubtasks=true&limit=2"
    );
    const body = await listBody(response);
    expect(response.status).toBe(200);
    expect(body.meta).toMatchObject({ total: 7, totalPages: 4 });
    expect(body.data[0]).toMatchObject({
      id: "one",
      subtasks: [{ id: "sub" }],
      externalLinks: [{ id: "link" }],
    });
    expect(queries).toHaveLength(3);
    expect(sql(queries[0]!.fields.total as SQL).sql).toContain(
      "count(*) over()"
    );
    expect(sql(queries[0]!.predicate!).params).toEqual(
      expect.arrayContaining([USER, "2026-12-07", "2026-12-13"])
    );
  });
  it("returns an empty first page without extra count or enrichment queries", async () => {
    results = [[]];
    const body = await listBody(await request("/tasks"));
    expect(body).toMatchObject({ data: [], meta: { total: 0, totalPages: 0 } });
    expect(queries).toHaveLength(1);
  });
  it("preserves correct totals for a page beyond the end", async () => {
    results = [[], [{ count: 3 }]];
    const body = await listBody(
      await request("/time-blocks?page=3&limit=2&includeTasks=false")
    );
    expect(body.meta).toMatchObject({ page: 3, total: 3, totalPages: 2 });
    expect(queries).toHaveLength(2);
    expect(queries[0]?.offset).toBe(4);
  });
  it("skips the task join for plain blocks and applies owner/date/unassigned filters", async () => {
    results = [[{ timeBlock: { id: "one", taskId: null }, total: 1 }]];
    const body = await listBody(
      await request(
        "/time-blocks?includeTasks=false&unassignedOnly=true&from=2026-12-07&to=2026-12-13"
      )
    );
    expect(body.data).toEqual([{ id: "one", taskId: null, task: null }]);
    expect(queries).toHaveLength(1);
    expect(queries[0]?.joins).toBe(0);
    const predicate = sql(queries[0]!.predicate!);
    expect(predicate.params).toEqual(
      expect.arrayContaining([USER, "2026-12-07", "2026-12-13"])
    );
    expect(predicate.sql).toContain('"task_id" is null');
  });
  it("preserves joined task responses by default", async () => {
    results = [[{ timeBlock: { id: "one" }, task: { id: "task" }, total: 1 }]];
    const body = await listBody(await request("/time-blocks"));
    expect(body.data[0]?.task).toEqual({ id: "task" });
    expect(queries[0]?.joins).toBe(1);
  });
  it("rejects an inverted date range before querying the database", async () => {
    for (const path of ["tasks", "time-blocks"])
      expect(
        (await request(`/${path}?from=2026-12-14&to=2026-12-07`)).status
      ).toBe(400);
    expect(queries).toHaveLength(0);
  });
});
