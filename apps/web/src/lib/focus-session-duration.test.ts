import { expect, it } from "vitest";
import {
  currentRunSeconds,
  parseSessionDuration,
} from "./focus-session-duration";

it("shows only this activation while retaining the task total separately", () => {
  expect(currentRunSeconds(4253 + 12, 4253)).toBe(12);
  expect(currentRunSeconds(20, 0)).toBe(20);
  expect(currentRunSeconds(0, 4253)).toBe(0);
});
it("preserves seconds, supports minutes and hours, and accepts clearing a run", () => {
  expect(parseSessionDuration("0:00:35")).toBe(35);
  expect(parseSessionDuration("45")).toBe(2700);
  expect(parseSessionDuration("1:00")).toBe(3600);
  expect(parseSessionDuration("0")).toBe(0);
  expect(parseSessionDuration("0:00:00")).toBe(0);
  expect(parseSessionDuration("25:00:00")).toBeNull();
  expect(parseSessionDuration("1:99:00")).toBeNull();
});
