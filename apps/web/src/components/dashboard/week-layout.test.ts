import { describe, expect, it } from "vitest";
import {
  dayClock,
  dayColumnWidth,
  fitWithinDay,
  packOverlaps,
} from "./week-layout";

const day = new Date(2026, 11, 4);
const at = (mins: number) => new Date(2026, 11, 4, 0, mins);
const block = (id: string, start: number, end: number) => ({
  id,
  start: at(start),
  end: at(end),
});

describe("parallel weekly blocks", () => {
  it("widens crowded days and bounds their size", () => {
    expect(dayColumnWidth(packOverlaps([]))).toBe(152);
    expect(
      dayColumnWidth(
        packOverlaps(
          Array.from({ length: 4 }, (_, n) => block(String(n), 480, 540))
        )
      )
    ).toBe(384);
    expect(
      dayColumnWidth(
        packOverlaps(
          Array.from({ length: 20 }, (_, n) => block(String(n), 480, 540))
        )
      )
    ).toBe(480);
  });
  it("expands into free columns after a crowded section", () => {
    const packed = packOverlaps([
      block("long", 480, 720),
      block("a", 480, 540),
      block("b", 480, 540),
      block("later", 540, 660),
    ]);
    expect(packed.get("later")).toEqual({
      col: 1,
      cols: 3,
      span: 2,
      overlaps: true,
    });
    expect(packed.get("a")?.span).toBe(1);
  });

  it("never expands over an overlapping item in a later column", () => {
    const packed = packOverlaps([
      block("a", 480, 720),
      block("b", 480, 540),
      block("c", 510, 600),
      block("d", 540, 660),
    ]);
    expect(packed.get("d")?.span).toBe(1);
  });

  it("keeps touching intervals full width in separate clusters", () => {
    const packed = packOverlaps([block("a", 480, 540), block("b", 540, 600)]);
    expect([...packed.values()]).toEqual(
      Array(2).fill({ col: 0, cols: 1, span: 1, overlaps: false })
    );
  });

  it("never puts simultaneous intervals in the same horizontal space", () => {
    const items = Array.from({ length: 60 }, (_, n) =>
      block(
        String(n),
        360 + ((n * 37) % 500),
        360 + ((n * 37) % 500) + 15 + ((n * 19) % 160)
      )
    );
    const packed = packOverlaps(items);
    for (const a of items)
      for (const b of items) {
        if (a.id === b.id || a.start >= b.end || b.start >= a.end) continue;
        const left = packed.get(a.id)!;
        const right = packed.get(b.id)!;
        expect(
          left.col + left.span <= right.col ||
            right.col + right.span <= left.col
        ).toBe(true);
      }
  });
});

describe("24-hour boundary", () => {
  it("keeps dashboard drops between 06:00 and 24:00", () => {
    expect(fitWithinDay(300, 60, 360)).toEqual({
      startMin: 360,
      durationMins: 60,
    });
    expect(fitWithinDay(1425, 90, 360)).toEqual({
      startMin: 1350,
      durationMins: 90,
    });
    expect(fitWithinDay(360, 1440, 360)).toEqual({
      startMin: 360,
      durationMins: 1080,
    });
  });
  it("keeps a late dropped block inside the day with its duration intact", () => {
    expect(fitWithinDay(1425, 90)).toEqual({
      startMin: 1350,
      durationMins: 90,
    });
    expect(fitWithinDay(-30, 60)).toEqual({ startMin: 0, durationMins: 60 });
    expect(fitWithinDay(1425, 15)).toEqual({
      startMin: 1425,
      durationMins: 15,
    });
  });
  it("labels midnight as 24:00 only for the displayed day's endpoint", () => {
    expect(dayClock(at(1440), day)).toBe("24:00");
    expect(dayClock(at(0), day)).toBe("00:00");
    expect(dayClock(at(1430), day)).toBe("23:50");
  });
});
