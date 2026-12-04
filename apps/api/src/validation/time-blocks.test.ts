import { describe, expect, it } from "vitest";
import {
  calculateDuration,
  calculateEndTime,
  minutesToTime,
  createTimeBlockSchema,
  updateTimeBlockSchema,
  cascadeResizeSchema,
} from "./time-blocks";

describe("end-of-day scheduling", () => {
  it("accepts an end at 24:00 with the correct duration", () => {
    expect(
      createTimeBlockSchema.safeParse({
        title: "Late study",
        date: "2026-12-04",
        startTime: "23:00",
        endTime: "24:00",
      }).success
    ).toBe(true);
    expect(calculateDuration("23:00", "24:00")).toBe(60);
    expect(calculateEndTime("23:00", 60)).toBe("24:00");
    expect(minutesToTime(1440)).toBe("24:00");
    expect(
      updateTimeBlockSchema.safeParse({ startTime: "23:45", endTime: "24:00" })
        .success
    ).toBe(true);
    expect(
      cascadeResizeSchema.safeParse({ startTime: "22:30", endTime: "24:00" })
        .success
    ).toBe(true);
  });
  it("keeps 24:00 an end boundary and rejects invalid or reversed times", () => {
    for (const [startTime, endTime] of [
      ["24:00", "24:00"],
      ["23:00", "24:01"],
      ["23:00", "00:00"],
      ["12:00", "11:00"],
    ]) {
      expect(
        createTimeBlockSchema.safeParse({
          title: "Invalid",
          date: "2026-12-04",
          startTime,
          endTime,
        }).success
      ).toBe(false);
    }
  });
});
