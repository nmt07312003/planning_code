import { describe, expect, it, vi } from "vitest";
import {
  createActivityCopies,
  type ActivityScheduleApi,
} from "./activity-scheduling";

const activity = {
  id: "study",
  title: "Ôn tiếng Anh",
  estimatedMins: 45,
  color: "#6366F1",
  priority: "P1" as const,
};
function fixture() {
  const createTask = vi.fn().mockResolvedValue({ id: "task-1" });
  const createBlock = vi.fn().mockResolvedValue({ id: "block-1" });
  const api = {
    tasks: { create: createTask },
    timeBlocks: { create: createBlock },
  } as ActivityScheduleApi;
  return { api, createTask, createBlock };
}

describe("adding reusable activities to days", () => {
  it("creates one copy per unique date and preserves the activity's estimate and priority", async () => {
    const { api, createTask, createBlock } = fixture();
    const result = await createActivityCopies(api, activity, [
      "2026-12-03",
      "2026-12-02",
      "2026-12-02",
    ]);
    expect(result.createdDates).toEqual(["2026-12-02", "2026-12-03"]);
    expect(createTask).toHaveBeenCalledTimes(2);
    expect(createTask).toHaveBeenCalledWith(
      expect.objectContaining({
        title: activity.title,
        activityId: activity.id,
        estimatedMins: 45,
        priority: "P1",
      })
    );
    expect(createBlock).not.toHaveBeenCalled();
  });

  it("keeps only failed dates for a retry after partial task creation", async () => {
    const { api, createTask } = fixture();
    createTask.mockRejectedValueOnce(new Error("offline"));
    const result = await createActivityCopies(api, activity, [
      "2026-12-02",
      "2026-12-03",
    ]);
    expect(result.failedDates).toEqual(["2026-12-02"]);
    expect(result.createdDates).toEqual(["2026-12-03"]);
    await createActivityCopies(api, activity, result.failedDates);
    expect(createTask).toHaveBeenCalledTimes(3);
    expect(
      createTask.mock.calls.filter(
        ([input]) => input.scheduledDate === "2026-12-03"
      )
    ).toHaveLength(1);
  });

  it("reports an existing task as created even when its time block fails", async () => {
    const { api, createTask, createBlock } = fixture();
    createBlock.mockRejectedValueOnce(new Error("unavailable"));
    const result = await createActivityCopies(
      api,
      activity,
      ["2026-12-02"],
      "09:00"
    );
    expect(result).toMatchObject({
      created: 1,
      failed: 0,
      failedDates: [],
      unscheduledDates: ["2026-12-02"],
    });
    expect(createTask).toHaveBeenCalledTimes(1);
    expect(createBlock).toHaveBeenCalledWith(
      expect.objectContaining({ taskId: "task-1", color: "#6366F1" })
    );
    const input = createBlock.mock.calls[0]![0];
    expect((input.endTime.getTime() - input.startTime.getTime()) / 60000).toBe(
      45
    );
  });
});
