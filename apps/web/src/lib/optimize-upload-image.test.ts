import { afterEach, describe, expect, it, vi } from "vitest";
import { optimizeUploadImage } from "./optimize-upload-image";
afterEach(() => vi.unstubAllGlobals());
describe("lightweight image uploads", () => {
  it("keeps small images and animated GIFs untouched", async () => {
    const small = new File(["image"], "small.png", { type: "image/png" });
    const gif = new File([new Uint8Array(300000)], "animated.gif", {
      type: "image/gif",
    });
    expect(await optimizeUploadImage(small)).toBe(small);
    expect(await optimizeUploadImage(gif)).toBe(gif);
  });
  it("limits photo dimensions, uses smaller WebP and releases the decoded image", async () => {
    const close = vi.fn(),
      drawImage = vi.fn();
    vi.stubGlobal(
      "createImageBitmap",
      vi.fn().mockResolvedValue({ width: 4000, height: 2000, close })
    );
    const canvas = {
      width: 0,
      height: 0,
      getContext: () => ({ drawImage }),
      toBlob: (callback: (blob: Blob) => void) =>
        callback(new Blob(["smaller"], { type: "image/webp" })),
    };
    vi.stubGlobal("document", { createElement: () => canvas });
    const file = new File([new Uint8Array(300000)], "photo.png", {
      type: "image/png",
    });
    const result = await optimizeUploadImage(file);
    expect(result.name).toBe("photo.webp");
    expect(result.size).toBeLessThan(file.size);
    expect([canvas.width, canvas.height]).toEqual([1600, 800]);
    expect(close).toHaveBeenCalledOnce();
  });
});
