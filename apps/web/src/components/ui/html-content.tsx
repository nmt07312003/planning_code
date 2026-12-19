"use client";
import DOMPurify from "dompurify";
import { useMemo } from "react";
import { cn } from "@/lib/utils";
import { AttachmentCard, type PreviewFile } from "./attachment-preview";

export function HtmlContent({
  html,
  className,
}: {
  html: string;
  className?: string;
}) {
  const content = useMemo(() => {
    const clean = DOMPurify.sanitize(html || "", {
      ALLOWED_TAGS: [
        "p",
        "br",
        "strong",
        "b",
        "em",
        "i",
        "u",
        "s",
        "a",
        "ul",
        "ol",
        "li",
        "blockquote",
        "pre",
        "code",
        "span",
        "div",
        "img",
        "video",
        "h1",
        "h2",
        "h3",
        "h4",
        "h5",
        "h6",
        "hr",
      ],
      ALLOWED_ATTR: [
        "href",
        "target",
        "rel",
        "class",
        "src",
        "alt",
        "title",
        "data-type",
        "data-src",
        "data-filename",
        "data-content-type",
        "data-size",
      ],
    });
    const doc = new DOMParser().parseFromString(clean, "text/html");
    const files: PreviewFile[] = [];
    doc
      .querySelectorAll('img,video,div[data-type="file-attachment"]')
      .forEach((el) => {
        const url = el.getAttribute("data-src") || el.getAttribute("src") || "";
        if (/^(https?:\/\/|\/uploads\/|\/roadmap-files\/)/i.test(url))
          files.push({
            url,
            filename:
              el.getAttribute("data-filename") ||
              el.getAttribute("alt") ||
              el.getAttribute("title") ||
              (el.tagName === "IMG" ? "Attached image" : "Attachments"),
            contentType:
              el.getAttribute("data-content-type") ||
              (el.tagName === "IMG"
                ? "image/*"
                : el.tagName === "VIDEO"
                  ? "video/mp4"
                  : "application/octet-stream"),
            size: Number(el.getAttribute("data-size")) || 0,
          });
        el.remove();
      });
    doc.querySelectorAll("a").forEach((a) => {
      a.setAttribute("rel", "noopener noreferrer");
    });
    return {
      text: doc.body.innerHTML,
      hasText: !!doc.body.textContent?.trim(),
      files,
    };
  }, [html]);
  if (!content.hasText && !content.files.length) return null;
  return (
    <div className={cn("space-y-2", className)}>
      {content.hasText && (
        <div
          className="prose dark:prose-invert max-w-none text-[13px] leading-relaxed prose-p:my-0.5 prose-ul:my-0.5 prose-ol:my-0.5 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 prose-headings:font-semibold prose-headings:my-1 prose-a:underline"
          dangerouslySetInnerHTML={{ __html: content.text }}
        />
      )}
      {content.files.map((file, index) => (
        <AttachmentCard key={`${file.url}-${index}`} file={file} />
      ))}
    </div>
  );
}
