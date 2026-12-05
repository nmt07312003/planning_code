import { useRef, useState } from "react";
import { Download, Paperclip, Trash2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  AttachmentCard,
  downloadAttachment,
} from "@/components/ui/attachment-preview";
import { useTaskAttachments } from "@/hooks/useTaskAttachments";
import { toast } from "@/hooks/use-toast";

export function TaskAttachments({ taskId }: { taskId: string }) {
  const {
    attachments,
    isLoading,
    isError,
    upload,
    delete: remove,
    isDeleting,
  } = useTaskAttachments(taskId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const busyRef = useRef(false);
  const add = async (files: File[]) => {
    if (busyRef.current || !files.length) return;
    busyRef.current = true;
    setBusy(true);
    setError("");
    try {
      for (const file of files) await upload(file);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Chưa tải được tệp. Bạn thử lại nhé."
      );
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };
  return (
    <section
      className="space-y-2 rounded-xl border border-primary/10 bg-primary/5 p-3"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        void add(Array.from(e.dataTransfer.files));
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">
          Tài liệu của công việc{" "}
          {attachments.length ? `(${attachments.length})` : ""}
        </h3>
        <Button
          size="sm"
          variant="outline"
          disabled={busy}
          onClick={() => input.current?.click()}
        >
          <Paperclip className="mr-1.5 h-4 w-4" />
          {busy ? "Đang tải…" : "Thêm ảnh / tệp"}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        Lưu đề bài, ảnh minh họa hoặc kết quả của việc này. Bấm tên tệp để mở
        xem; có thể kéo thả tệp vào đây.
      </p>
      <input
        type="file"
        ref={input}
        className="hidden"
        multiple
        aria-label="Chọn tài liệu công việc"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          void add(files);
        }}
      />
      {(isLoading || busy) && (
        <p role="status" className="flex items-center gap-2 text-xs">
          <Loader2 className="h-4 w-4 animate-spin" />
          {busy ? "Đang lưu tệp vào công việc…" : "Đang tải tài liệu…"}
        </p>
      )}
      {(error || isError) && (
        <p role="alert" className="text-sm text-destructive">
          {error ||
            "Chưa tải được danh sách tài liệu. Đóng và mở lại công việc để thử lại nhé."}
        </p>
      )}
      <div className="space-y-2">
        {attachments.map((file) => (
          <AttachmentCard
            key={file.id}
            file={file}
            actions={
              <div className="flex shrink-0 flex-col">
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={`Tải xuống ${file.filename}`}
                  onClick={() =>
                    void downloadAttachment(file).catch(() =>
                      toast({
                        variant: "destructive",
                        title: "Chưa tải được tệp",
                      })
                    )
                  }
                >
                  <Download className="h-4 w-4" />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  disabled={busy || isDeleting}
                  aria-label={`Xóa tệp ${file.filename}`}
                  onClick={() => {
                    if (
                      window.confirm(
                        `Xóa tệp “${file.filename}” khỏi công việc này?`
                      )
                    )
                      void remove(file.id).catch(() => {});
                  }}
                >
                  <Trash2 className="h-4 w-4 text-muted-foreground" />
                </Button>
              </div>
            }
          />
        ))}
      </div>
    </section>
  );
}
