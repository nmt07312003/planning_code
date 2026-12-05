export function attachmentPreviewKind(type: string, filename: string) {
  if (type.startsWith("image/") && type !== "image/svg+xml") return "image";
  if (type.startsWith("video/")) return "video";
  if (type === "application/pdf" || /\.pdf$/i.test(filename)) return "pdf";
  if (
    type.startsWith("text/") ||
    type === "application/json" ||
    /\.(txt|md|csv|json)$/i.test(filename)
  )
    return "text";
  return "download";
}

/** Media-only notes are meaningful too; empty editor paragraphs are not. */
export function hasRichTextContent(html: string) {
  return (
    /<(img|video)\b/i.test(html) ||
    /data-type=["']file-attachment["']/i.test(html) ||
    html
      .replace(/<[^>]*>/g, "")
      .replace(/&nbsp;|&#160;/g, " ")
      .trim().length > 0
  );
}
