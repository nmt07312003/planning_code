import { describe, expect, it } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve, sep } from "node:path";
import { GardenImageStore, validateGardenImage } from "./garden-images";
const png =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl6wT8AAAAASUVORK5CYII=";
const owner = "63ad965e-b96c-4141-83c2-6bdad278c6a7",
  other = "85073ad9-502c-41be-99e2-0bd292c94917";
describe("private garden image storage", () => {
  it("validates raster content and rejects SVG, false types, empty and oversized data", () => {
    expect(validateGardenImage(png)).toBe(png);
    for (const bad of [
      "data:image/svg+xml;base64,PHN2Zz4=",
      "data:image/png;base64,SGVsbG8=",
      "data:image/jpeg;base64,",
      "data:image/png;base64," + "A".repeat(800000),
    ])
      expect(() => validateGardenImage(bad)).toThrow();
  });
  it("persists a photo under its owner and rejects other owners and path traversal", async () => {
    const root = await mkdtemp(join(tmpdir(), "nbteaa-image-test-"));
    try {
      const store = new GardenImageStore(root),
        id = await store.save(owner, png);
      expect(await new GardenImageStore(root).read(owner, id)).toBe(png);
      await expect(store.read(other, id)).rejects.toThrow();
      await expect(store.read(owner, "../secrets")).rejects.toThrow();
      await expect(store.save("../outside", png)).rejects.toThrow();
    } finally {
      if (
        !resolve(root).startsWith(resolve(tmpdir()) + sep) ||
        !root.includes("nbteaa-image-test-")
      )
        throw new Error("Unsafe test cleanup");
      await rm(root, { recursive: true, force: true });
    }
  });
});
