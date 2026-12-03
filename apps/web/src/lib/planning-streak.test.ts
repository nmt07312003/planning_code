import { describe, expect, it, vi } from "vitest";
import { fetchPlanningHistory } from "./planning-streak";
import type { Task } from "@open-sunsama/types";

const task = (scheduledDate: string | null, id = scheduledDate || "backlog") =>
  ({ id, scheduledDate }) as Task;

describe("planning history pagination", () => {
  it("loads all pages, forwards cancellation and deduplicates tasks", async () => {
    const firstPage = Array.from({ length: 1000 }, (_, i) =>
      task("2026-12-01", `task-${i}`)
    );
    const list = vi
      .fn()
      .mockResolvedValueOnce({ data: firstPage, meta: { totalPages: 2 } })
      .mockResolvedValueOnce({
        data: [firstPage[999], task("2026-12-02", "today")],
        meta: { totalPages: 2 },
      });
    const signal = new AbortController().signal;
    const history = await fetchPlanningHistory(list, "2026-12-02", signal);
    expect(history).toHaveLength(1001);
    expect(history.at(-1)?.scheduledDate).toBe("2026-12-02");
    expect(list).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        page: 2,
        scheduledDateTo: "2026-12-02",
        limit: 1000,
      }),
      { signal }
    );
  });

  it("fails the query rather than showing a partial, shortened streak", async () => {
    const list = vi
      .fn()
      .mockResolvedValueOnce({
        data: [task("2026-12-01")],
        meta: { totalPages: 2 },
      })
      .mockRejectedValueOnce(new Error("offline"));
    await expect(fetchPlanningHistory(list, "2026-12-02")).rejects.toThrow(
      "offline"
    );
  });
});
