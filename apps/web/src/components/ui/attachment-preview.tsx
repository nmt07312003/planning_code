import { lazy, Suspense, useEffect, useState } from "react";
import {
  Download,
  FileText,
  Loader2,
  RotateCw,
  ZoomIn,
  ZoomOut,
  Eye,
} from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "./dialog";
import { Button } from "./button";
import {
  getRoadmapFileBlob,
  privateRoadmapFileId,
  downloadRoadmapFile,
} from "@/lib/roadmap-files";
import { resolveUploadUrl } from "@/lib/utils";
import { attachmentPreviewKind } from "@/lib/attachment-preview";
import { usePrivateAttachmentUrl } from "@/hooks/usePrivateAttachmentUrl";
import { formatFileSize } from "@/hooks/useUploadAttachment";
import { toast } from "@/hooks/use-toast";
const PdfPreview = lazy(() => import("./pdf-preview"));

export interface PreviewFile {
  url: string;
  filename: string;
  contentType: string;
  size: number;
}

export async function downloadAttachment(file: PreviewFile) {
  const id = privateRoadmapFileId(file.url);
  if (id) return downloadRoadmapFile({ ...file, id });
  const a = document.createElement("a");
  a.href = resolveUploadUrl(file.url) ?? file.url;
  a.download = file.filename;
  a.rel = "noopener";
  document.body.append(a);
  a.click();
  a.remove();
}

export function AttachmentPreview({
  file,
  open,
  onOpenChange,
}: {
  file: PreviewFile;
  open: boolean;
  onOpenChange: (value: boolean) => void;
}) {
  const [resource, setResource] = useState<{
    url: string;
    text?: string;
  } | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [zoom, setZoom] = useState(1);
  const kind = attachmentPreviewKind(file.contentType, file.filename);
  useEffect(() => {
    if (!open) return;
    setResource(null);
    setError("");
    setZoom(1);
    if (kind === "download") return;
    let active = true;
    let url: string | undefined;
    const controller = new AbortController();
    const id = privateRoadmapFileId(file.url);
    const load = async () => {
      const blob = id
        ? await getRoadmapFileBlob({ id }, controller.signal)
        : await fetch(resolveUploadUrl(file.url) ?? file.url, {
            signal: controller.signal,
          }).then((r) => {
            if (!r.ok) throw new Error();
            return r.blob();
          });
      if (!active) return;
      if (kind === "text") {
        const text = await blob.slice(0, 512_000).text();
        if (active)
          setResource({
            url: "",
            text:
              text +
              (blob.size > 512_000
                ? "\n… Xem phần còn lại trong bản tải xuống."
                : ""),
          });
      } else {
        url = URL.createObjectURL(
          new Blob([blob], {
            type: kind === "pdf" ? "application/pdf" : file.contentType,
          })
        );
        setResource({ url });
      }
    };
    void load().catch((e) => {
      if (active && e.name !== "AbortError")
        setError("Chưa mở được tệp. Bạn có thể thử lại hoặc tải về.");
    });
    return () => {
      active = false;
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [open, file.url, file.contentType, kind, attempt]);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="flex h-[90dvh] w-[96vw] max-w-5xl flex-col gap-0 overflow-hidden p-0"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border bg-primary/5 p-4 pr-12">
          <div className="min-w-0 flex-1">
            <DialogTitle className="break-all text-base">
              {file.filename}
            </DialogTitle>
            <p className="mt-1 text-xs text-muted-foreground">
              {file.size ? formatFileSize(file.size) + " · " : ""}Xem tài liệu
              đính kèm
            </p>
          </div>
          {kind === "image" && resource && (
            <>
              <Button
                variant="outline"
                size="icon"
                aria-label="Thu nhỏ ảnh"
                disabled={zoom <= 0.5}
                onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))}
              >
                <ZoomOut className="h-4 w-4" />
              </Button>
              <span className="text-xs tabular-nums">
                {Math.round(zoom * 100)}%
              </span>
              <Button
                variant="outline"
                size="icon"
                aria-label="Phóng to ảnh"
                disabled={zoom >= 3}
                onClick={() => setZoom((z) => Math.min(3, z + 0.25))}
              >
                <ZoomIn className="h-4 w-4" />
              </Button>
            </>
          )}
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              void downloadAttachment(file).catch(() =>
                toast({ variant: "destructive", title: "Chưa tải được tệp" })
              )
            }
          >
            <Download className="mr-1.5 h-4 w-4" />
            Tải xuống
          </Button>
        </div>
        <div className="min-h-0 flex-1 overflow-auto bg-muted/25 p-3">
          {kind === "download" ? (
            <div className="flex h-full flex-col items-center justify-center gap-4 text-center">
              <FileText className="h-14 w-14 text-primary" />
              <h3 className="font-semibold">
                Tài liệu này mở bằng ứng dụng trên máy
              </h3>
              <p className="max-w-md text-sm text-muted-foreground">
                Word, Excel, PowerPoint và ZIP được giữ nguyên để bạn dùng làm
                tài liệu tham khảo. Bấm Tải xuống rồi mở bằng ứng dụng phù hợp.
              </p>
            </div>
          ) : error ? (
            <div
              role="alert"
              className="flex h-full flex-col items-center justify-center gap-4 text-center"
            >
              <p>{error}</p>
              <Button
                variant="outline"
                onClick={() => setAttempt((n) => n + 1)}
              >
                <RotateCw className="mr-2 h-4 w-4" />
                Thử lại
              </Button>
            </div>
          ) : !resource ? (
            <div
              role="status"
              className="flex h-full items-center justify-center gap-2"
            >
              <Loader2 className="h-5 w-5 animate-spin" />
              Đang mở tài liệu…
            </div>
          ) : kind === "image" ? (
            <div className="flex min-h-full items-start justify-center">
              <img
                src={resource.url}
                alt={file.filename}
                className="h-auto max-w-none rounded-lg"
                style={{
                  width: `${zoom * 100}%`,
                  maxHeight: zoom <= 1 ? "calc(90dvh - 110px)" : undefined,
                  objectFit: "contain",
                }}
                onError={() =>
                  setError(
                    "Không đọc được ảnh này. Hãy thử tải bản gốc về máy."
                  )
                }
              />
            </div>
          ) : kind === "pdf" ? (
            <Suspense
              fallback={
                <p role="status" className="p-4 text-sm">
                  Đang mở bộ đọc PDF…
                </p>
              }
            >
              <PdfPreview url={resource.url} />
            </Suspense>
          ) : kind === "video" ? (
            <video
              src={resource.url}
              controls
              className="h-full w-full"
              onError={() =>
                setError(
                  "Trình duyệt chưa đọc được video này. Bạn có thể tải về để mở."
                )
              }
            />
          ) : (
            <pre className="whitespace-pre-wrap break-words rounded-xl bg-card p-4 text-sm leading-relaxed">
              {resource.text}
            </pre>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function AttachmentCard({
  file,
  actions,
}: {
  file: PreviewFile;
  actions?: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const image =
    attachmentPreviewKind(file.contentType, file.filename) === "image";
  const thumbnail = usePrivateAttachmentUrl(file.url, image);
  return (
    <div
      className="flex min-w-0 items-center gap-2 rounded-xl border border-primary/15 bg-card p-2 shadow-sm"
      onClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        aria-label={`Xem ${file.filename}`}
        onClick={() => setOpen(true)}
        className="flex min-w-0 flex-1 items-center gap-3 rounded-lg text-left hover:bg-primary/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
      >
        <span className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-primary/10 text-primary">
          {image && thumbnail.url && !thumbnail.error ? (
            <img
              src={thumbnail.url}
              alt=""
              loading="lazy"
              className="h-full w-full object-cover"
            />
          ) : (
            <FileText className="h-6 w-6" />
          )}
        </span>
        <span className="min-w-0">
          <span className="block break-all text-sm font-medium">
            {file.filename}
          </span>
          <span className="mt-1 block text-xs text-muted-foreground">
            {file.size ? `${formatFileSize(file.size)} · ` : ""}
            {attachmentPreviewKind(file.contentType, file.filename) ===
            "download"
              ? "Tài liệu tham khảo"
              : "Xem ngay trong web"}
          </span>
          <span className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-primary">
            <Eye className="h-3.5 w-3.5" />
            Mở tài liệu
          </span>
        </span>
      </button>
      {actions}
      <AttachmentPreview file={file} open={open} onOpenChange={setOpen} />
    </div>
  );
}
