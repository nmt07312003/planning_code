import { expect, it } from "vitest";
import { plannerDate, plannerWeek } from "./planner-search";

it("accepts real calendar dates and rejects malformed or overflowing links", () => {
  expect(plannerDate("2026-12-07")).toBe("2026-12-07");
  expect(plannerDate("2028-02-29")).toBe("2028-02-29");
  for (const value of [
    undefined,
    [],
    "2026-02-29",
    "2026-13-01",
    "tomorrow",
    "2026-1-1",
  ]) {
    expect(plannerDate(value)).toBeUndefined();
  }
});
it("preserves a valid week offset without allowing invalid date ranges", () => {
  expect(plannerWeek("1")).toBe(1);
  expect(plannerWeek(-4)).toBe(-4);
  for (const value of [undefined, {}, 1.5, "hello", Infinity, 521])
    expect(plannerWeek(value)).toBeUndefined();
});
