import { describe, it, expect } from "vitest";
import {
  attachmentPreviewKind,
  hasRichTextContent,
} from "./attachment-preview";
describe("attachment previews and saved notes", () => {
  it("retains image, video and file-only notes", () => {
    for (const html of [
      '<p><img src="/roadmap-files/123"></p>',
      '<video src="/uploads/video.mp4"></video>',
      '<div data-type="file-attachment" data-src="/roadmap-files/123"></div>',
    ])
      expect(hasRichTextContent(html)).toBe(true);
    expect(hasRichTextContent("<p><br></p><p>&nbsp;</p>")).toBe(false);
  });
  it("chooses supported preview formats and a truthful fallback", () => {
    expect(attachmentPreviewKind("image/webp", "photo.webp")).toBe("image");
    expect(attachmentPreviewKind("application/octet-stream", "brief.pdf")).toBe(
      "pdf"
    );
    expect(attachmentPreviewKind("application/json", "plan.json")).toBe("text");
    expect(
      attachmentPreviewKind(
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "brief.docx"
      )
    ).toBe("download");
    expect(attachmentPreviewKind("text/html", "script.html")).toBe("text");
  });
});
