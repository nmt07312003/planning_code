import { describe, expect, it } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve, sep } from "node:path";
import { RoadmapFileStore, validateRoadmapFile } from "./roadmap-files";
const owner = "63ad965e-b96c-4141-83c2-6bdad278c6a7",
  other = "85073ad9-502c-41be-99e2-0bd292c94917";

describe("private roadmap files", () => {
  it("limits file types and size and normalizes names", () => {
    expect(validateRoadmapFile("../Kế hoạch.txt", "", 12)).toEqual({
      filename: "Kế hoạch.txt",
      contentType: "text/plain",
      size: 12,
    });
    expect(
      validateRoadmapFile("book.pdf", "application/pdf", 12).filename
    ).toBe("book.pdf");
    for (const [name, type, size] of [
      ["x.html", "text/html", 12],
      ["x.svg", "image/svg+xml", 12],
      ["x.txt", "text/plain", 0],
      ["x.txt", "text/plain", 11 * 1024 * 1024],
    ] as const) {
      expect(() => validateRoadmapFile(name, type, size)).toThrow();
    }
  });
  it("persists binary bytes across instances, isolates owners and removes exact files", async () => {
    const root = await mkdtemp(join(tmpdir(), "planner-file-test-"));
    try {
      const store = new RoadmapFileStore(root),
        bytes = Buffer.from([0, 255, 12, 88]);
      const file = await store.save(
        owner,
        "sample.pdf",
        "application/pdf",
        bytes
      );
      expect(
        (await new RoadmapFileStore(root).read(owner, file.id)).bytes
      ).toEqual(bytes);
      await expect(store.read(other, file.id)).rejects.toThrow();
      await expect(store.remove(other, file.id)).resolves.toBeUndefined();
      expect((await store.read(owner, file.id)).metadata).toEqual(file);
      await expect(store.read(owner, "../outside")).rejects.toThrow();
      await expect(
        store.save("../outside", "x.txt", "text/plain", bytes)
      ).rejects.toThrow();
      await store.remove(owner, file.id);
      await expect(store.read(owner, file.id)).rejects.toThrow();
    } finally {
      if (
        !resolve(root).startsWith(resolve(tmpdir()) + sep) ||
        !root.includes("planner-file-test-")
      )
        throw new Error("Unsafe test cleanup");
      await rm(root, { recursive: true, force: true });
    }
  });
});
