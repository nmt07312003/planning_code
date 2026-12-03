import { describe, expect, it } from "vitest";
import { userPreferencesSchema } from "./auth";
import { roadmapDetailsSchema } from "./roadmap-details";

describe("roadmap descriptions and documents", () => {
  const file = {
    id: "63ad965e-b96c-4141-83c2-6bdad278c6a7",
    filename: "Kế hoạch.pdf",
    contentType: "application/pdf",
    size: 100,
  };
  it("preserves each board's files while saving preferences", () => {
    const roadmapDetails = {
      one: { notes: "Step one", files: [file] },
      two: { notes: "Other board", files: [] },
    };
    const result = userPreferencesSchema.parse({
      themeMode: "light",
      colorTheme: "default",
      fontFamily: "geist",
      roadmapDetails,
      journeys30: [],
    });
    expect(result.roadmapDetails).toEqual(roadmapDetails);
    expect(result.journeys30).toEqual([]);
  });
  it("bounds files and notes and rejects duplicate file ids", () => {
    for (const value of [
      { board: { notes: "", files: [file, file] } },
      { board: { notes: "x".repeat(20001), files: [] } },
      { board: { notes: "", files: [{ ...file, size: 11 * 1024 * 1024 }] } },
      { board: { notes: "", files: [{ ...file, id: "../file" }] } },
    ])
      expect(roadmapDetailsSchema.safeParse(value).success).toBe(false);
  });
});
