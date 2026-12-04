import { describe, expect, it, vi } from "vitest";
import type { OpenSunsamaClient } from "./client.js";
import { createTimeBlocksApi } from "./time-blocks.js";

const block = (id: string, date = "2026-12-07", startTime = "09:00") => ({
  id,
  userId: "owner",
  taskId: "task",
  title: id,
  date,
  startTime,
  endTime: "10:00",
  color: "#A78BFA",
  position: 0,
  createdAt: "2026-12-01T00:00:00Z",
  updatedAt: "2026-12-01T00:00:00Z",
});
const setup = () => {
  const get = vi.fn();
  return {
    get,
    api: createTimeBlocksApi({ get } as unknown as OpenSunsamaClient),
  };
};

describe("midnight serialization", () => {
  it("creates and reloads a block ending at next midnight on the original day", async () => {
    const raw = { ...block("late", "2026-12-04", "23:00"), endTime: "24:00" };
    const post = vi.fn().mockResolvedValue({ data: raw });
    const api = createTimeBlocksApi({ post } as unknown as OpenSunsamaClient);
    const item = await api.create({
      title: "Late study",
      startTime: new Date(2026, 11, 4, 23),
      endTime: new Date(2026, 11, 5),
    });
    expect(post.mock.calls[0]![1]).toMatchObject({
      date: "2026-12-04",
      startTime: "23:00",
      endTime: "24:00",
    });
    expect(+item.endTime - +item.startTime).toBe(60 * 60_000);
    expect(item.endTime.getDate()).toBe(5);
  });

  it("serializes resize and batch endpoints consistently", async () => {
    const raw = { ...block("late", "2026-12-04", "23:45"), endTime: "24:00" };
    const patch = vi.fn().mockResolvedValue({ data: raw });
    const post = vi.fn().mockResolvedValue({ data: [raw] });
    const api = createTimeBlocksApi({
      patch,
      post,
    } as unknown as OpenSunsamaClient);
    const input = {
      startTime: new Date(2026, 11, 4, 23, 45),
      endTime: new Date(2026, 11, 5),
    };
    await api.update("late", input);
    expect(patch.mock.calls[0]![1]).toMatchObject({ endTime: "24:00" });
    await api.batchCreate([{ title: "Late study", ...input }]);
    expect(post.mock.calls[0]![1].timeBlocks[0]).toMatchObject({
      endTime: "24:00",
    });
    patch.mockResolvedValue({ data: [raw] });
    await api.cascadeResize("late", input);
    expect(patch.mock.calls[1]![1]).toMatchObject({ endTime: "24:00" });
  });
});

describe("calendar list API contract", () => {
  it("uses the server's date range names while retaining precise timestamp bounds", async () => {
    const { get, api } = setup();
    get.mockResolvedValue({
      success: true,
      data: [
        block("early", undefined, "08:00"),
        block("in"),
        block("late", "2026-12-08"),
      ],
    });
    const data = await api.list({
      startTimeFrom: new Date(2026, 11, 7, 9),
      startTimeTo: new Date(2026, 11, 7, 18),
    });
    expect(data.map((item) => item.id)).toEqual(["in"]);
    expect(get).toHaveBeenCalledWith(
      "time-blocks",
      expect.objectContaining({
        searchParams: expect.objectContaining({
          from: "2026-12-07",
          to: "2026-12-07",
          includeTasks: "false",
        }),
      })
    );
    expect(get.mock.calls[0]![1].searchParams).not.toHaveProperty(
      "startTimeFrom"
    );
  });
  it("loads every page and forwards cancellation instead of truncating at 50", async () => {
    const { get, api } = setup();
    const first = Array.from({ length: 500 }, (_, i) => block(String(i)));
    get
      .mockResolvedValueOnce({ data: first, meta: { page: 1, totalPages: 2 } })
      .mockResolvedValueOnce({
        data: [block("499"), block("500")],
        meta: { page: 2, totalPages: 2 },
      });
    const controller = new AbortController();
    const data = await api.list(
      { date: "2026-12-07", unassignedOnly: true },
      { signal: controller.signal }
    );
    expect(data).toHaveLength(501);
    expect(get.mock.calls.map((call) => call[1].searchParams.page)).toEqual([
      1, 2,
    ]);
    for (const call of get.mock.calls) {
      expect(call[1].signal).toBe(controller.signal);
      expect(call[1].searchParams).toMatchObject({
        date: "2026-12-07",
        limit: 500,
        unassignedOnly: true,
      });
    }
  });
  it("only requests joined task data for the explicit with-tasks method", async () => {
    const { get, api } = setup();
    get.mockResolvedValue({
      data: [{ ...block("one"), task: { id: "task", title: "Study" } }],
    });
    const [item] = await api.listWithTasks();
    expect(item?.task?.id).toBe("task");
    expect(get.mock.calls[0]![1].searchParams.includeTasks).toBe("true");
  });
  it("propagates a later-page failure so incomplete data is never shown as complete", async () => {
    const { get, api } = setup();
    get
      .mockResolvedValueOnce({
        data: [block("one")],
        meta: { page: 1, totalPages: 2 },
      })
      .mockRejectedValueOnce(new Error("offline"));
    await expect(api.list()).rejects.toThrow("offline");
  });
});
