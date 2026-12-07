import { describe, expect, it } from "vitest";
import { correctedSessionFields } from "./session-correction.js";

describe("correcting a focus run", () => {
  const startedAt = new Date("2026-12-07T07:00:00Z");
  const endedAt = new Date("2026-12-07T09:00:00Z");
  it("removes forgotten overtime while preserving other runs", () => {
    const fields = correctedSessionFields({ startedAt, endedAt }, 3600, 9000);
    expect(fields).toEqual({
      endedAt: new Date("2026-12-07T08:00:00Z"),
      totalSeconds: 5400,
      actualMins: 90,
    });
  });
  it("clears only the selected run", () => {
    expect(correctedSessionFields({ startedAt, endedAt }, 0, 9000)).toEqual({
      endedAt: startedAt,
      totalSeconds: 1800,
      actualMins: 30,
    });
  });
  it("keeps exact seconds after a correction", () => {
    expect(
      correctedSessionFields({ startedAt, endedAt }, 61, 7265)
    ).toMatchObject({ totalSeconds: 126, actualMins: 3 });
  });
  it("can lengthen a saved run without rounding the other runs", () => {
    expect(
      correctedSessionFields({ startedAt, endedAt }, 7500, 7265)
    ).toMatchObject({ totalSeconds: 7565, actualMins: 127 });
  });
});
