import { describe, expect, it } from "vitest";
import type { WorkSession } from "@open-sunsama/types";
import { focusDayWindow, sessionSeconds } from "./focus-report";

describe("focus reports by calendar day", () => {
  it("uses the user's day rather than the browser's UTC date", () => {
    const range = focusDayWindow("2026-12-05", "Asia/Ho_Chi_Minh");
    expect(range.start.toISOString()).toBe("2026-12-04T17:00:00.000Z");
    expect(range.end.toISOString()).toBe("2026-12-05T17:00:00.000Z");
  });
  it("keeps DST days at their real lengths", () => {
    const spring = focusDayWindow("2026-03-08", "America/New_York");
    const autumn = focusDayWindow("2026-11-01", "America/New_York");
    expect((spring.end.getTime() - spring.start.getTime()) / 3600000).toBe(23);
    expect((autumn.end.getTime() - autumn.start.getTime()) / 3600000).toBe(25);
  });
  it("splits a session across midnight without counting it twice", () => {
    const run = {
      startedAt: new Date("2026-12-04T16:30:00Z"),
      endedAt: new Date("2026-12-04T17:30:00Z"),
      isRunning: false,
    } as WorkSession;
    const range = focusDayWindow("2026-12-05", "Asia/Ho_Chi_Minh");
    expect(
      sessionSeconds(run, range.start, range.end, new Date("2026-12-06"))
    ).toBe(1800);
  });
  it("extends running sessions only to now and excludes other days", () => {
    const range = focusDayWindow("2026-12-05", "UTC");
    const run = {
      startedAt: new Date("2026-12-05T10:00:00Z"),
      endedAt: new Date("2026-12-05T10:01:00Z"),
      isRunning: true,
    } as WorkSession;
    expect(
      sessionSeconds(
        run,
        range.start,
        range.end,
        new Date("2026-12-05T10:02:30Z")
      )
    ).toBe(150);
    expect(
      sessionSeconds(
        { ...run, isRunning: false, endedAt: new Date("2026-12-04T11:00:00Z") },
        range.start,
        range.end
      )
    ).toBe(0);
  });
});
