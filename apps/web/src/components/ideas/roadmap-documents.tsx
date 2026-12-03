import { useEffect, useRef, useState } from "react";
import { FileText, Paperclip, Download, X } from "lucide-react";
import type { RoadmapDetails, RoadmapFile } from "@open-sunsama/types";
import {
  Button,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui";
import { toast } from "@/hooks/use-toast";
import {
  uploadRoadmapFile,
  downloadRoadmapFile,
  removeRoadmapFile,
  getRoadmapFileBlob,
} from "@/lib/roadmap-files";
import { formatFileSize } from "@/hooks/useUploadAttachment";

export function RoadmapDocuments({
  details,
  onSave,
}: {
  details: RoadmapDetails;
  onSave: (
    transform: (current: RoadmapDetails) => RoadmapDetails
  ) => Promise<boolean>;
}) {
  const [notes, setNotes] = useState(details.notes);
  const [working, setWorking] = useState(false);
  const [open, setOpen] = useState(false);
  const busy = useRef(false);
  const fileInput = useRef<HTMLInputElement>(null);
  useEffect(() => setNotes(details.notes), [details.notes]);
  async function run(action: () => Promise<void>) {
    if (busy.current) return;
    busy.current = true;
    setWorking(true);
    try {
      await action();
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Chưa hoàn tất thao tác",
        description:
          error instanceof Error ? error.message : "Bạn thử lại nhé.",
      });
    } finally {
      busy.current = false;
      setWorking(false);
    }
  }
  return (
    <div className="rounded-xl border border-border/60 bg-card/70">
      <button
        type="button"
        className="flex min-h-10 w-full items-center gap-2 px-3 py-2 text-left text-sm font-medium hover:bg-accent"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <FileText className="h-4 w-4 shrink-0 text-primary" />
        Mô tả & tệp đính kèm
        <span className="ml-auto text-xs text-muted-foreground">
          {details.files.length} tệp · {open ? "Thu gọn" : "Mở"}
        </span>
      </button>
      {open && (
        <div className="max-h-[45dvh] space-y-3 overflow-y-auto border-t border-border/60 p-3">
          <label className="block text-xs font-medium">
            Mô tả / ghi chú lộ trình
            <textarea
              className="mt-2 min-h-24 w-full resize-y rounded-lg border border-border bg-background p-3 text-sm font-normal"
              placeholder="Mục tiêu, các bước dự kiến, tài liệu cần tham khảo…"
              maxLength={20000}
              value={notes}
              disabled={working}
              onChange={(event) => setNotes(event.target.value)}
            />
          </label>
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-muted-foreground">
              {notes !== details.notes ? "Mô tả chưa lưu" : "Mô tả đã lưu"}
            </span>
            <Button
              size="sm"
              variant="outline"
              disabled={working || notes === details.notes}
              onClick={() =>
                void run(async () => {
                  await onSave((current) => ({ ...current, notes }));
                })
              }
            >
              Lưu mô tả
            </Button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-medium">
              Tệp đính kèm ({details.files.length}/20)
            </span>
            <Button
              size="sm"
              variant="outline"
              disabled={working || details.files.length >= 20}
              onClick={() => fileInput.current?.click()}
            >
              <Paperclip className="mr-1.5 h-4 w-4" />
              Thêm ảnh / tệp đính kèm
            </Button>
          </div>
          <input
            ref={fileInput}
            type="file"
            multiple
            className="hidden"
            aria-label="Chọn tệp đính kèm"
            accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.md,.json,.zip,.jpg,.jpeg,.png,.gif,.webp,.mp4,.webm,.mov"
            onChange={(event) => {
              const files = Array.from(event.target.files ?? []);
              event.target.value = "";
              if (!files.length) return;
              void run(async () => {
                if (details.files.length + files.length > 20)
                  throw new Error(
                    "Mỗi lộ trình tối đa 20 tệp. Bạn hãy chọn ít tệp hơn nhé."
                  );
                for (const file of files) {
                  const uploaded = await uploadRoadmapFile(file);
                  if (
                    !(await onSave((current) => ({
                      ...current,
                      files: [...current.files, uploaded],
                    })))
                  )
                    break;
                }
              });
            }}
          />
          {!details.files.length && (
            <p className="text-xs text-muted-foreground">
              Chưa có tệp. Thêm ảnh, PDF, tài liệu Office, văn bản, video hoặc
              ZIP, tối đa 10 MB/tệp.
            </p>
          )}
          <ul className="space-y-2">
            {details.files.map((file) => (
              <li
                key={file.id}
                className="flex min-w-0 items-center gap-2 rounded-lg border border-border/60 px-3 py-2"
              >
                {file.contentType.startsWith("image/") ? (
                  <RoadmapImage file={file} />
                ) : (
                  <Paperclip className="h-4 w-4 shrink-0 text-primary" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="break-all text-sm">{file.filename}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatFileSize(file.size)}
                  </p>
                </div>
                <Button
                  size="icon"
                  variant="ghost"
                  disabled={working}
                  aria-label={`Tải xuống ${file.filename}`}
                  title="Tải xuống"
                  onClick={() => void run(() => downloadRoadmapFile(file))}
                >
                  <Download className="h-4 w-4" />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  disabled={working}
                  aria-label={`Gỡ tệp ${file.filename}`}
                  title="Gỡ tệp"
                  onClick={() => {
                    if (
                      window.confirm(
                        `Gỡ tệp “${file.filename}” khỏi lộ trình này?`
                      )
                    )
                      void run(async () => {
                        if (
                          await onSave((current) => ({
                            ...current,
                            files: current.files.filter(
                              (item) => item.id !== file.id
                            ),
                          }))
                        ) {
                          await removeRoadmapFile(file.id).catch(() => {});
                        }
                      });
                  }}
                >
                  <X className="h-4 w-4" />
                </Button>
              </li>
            ))}
          </ul>
          {working && (
            <p role="status" className="text-xs text-muted-foreground">
              Đang xử lý…
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function RoadmapImage({ file }: { file: RoadmapFile }) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let active = true,
      objectUrl: string | undefined;
    setFailed(false);
    void getRoadmapFileBlob(file)
      .then((blob) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(
          new Blob([blob], { type: file.contentType })
        );
        setUrl(objectUrl);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [file.id, file.contentType]);
  return (
    <>
      <button
        type="button"
        className="h-14 w-16 shrink-0 overflow-hidden rounded-lg border border-border bg-muted text-[10px] text-muted-foreground"
        disabled={!url || failed}
        aria-label={`Xem ảnh ${file.filename}`}
        onClick={() => setOpen(true)}
      >
        {url && !failed ? (
          <img
            src={url}
            alt={file.filename}
            className="h-full w-full object-cover"
            onError={() => setFailed(true)}
          />
        ) : failed ? (
          "Lỗi ảnh"
        ) : (
          "Đang tải…"
        )}
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle className="break-all pr-6">
              {file.filename}
            </DialogTitle>
          </DialogHeader>
          {url && (
            <img
              src={url}
              alt={file.filename}
              className="max-h-[70dvh] w-full object-contain"
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
