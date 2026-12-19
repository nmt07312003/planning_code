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
        e instanceof Error ? e.message : "Unable to load the file. Try again."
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
          Task attachments{" "}
          {attachments.length ? `(${attachments.length})` : ""}
        </h3>
        <Button
          size="sm"
          variant="outline"
          disabled={busy}
          onClick={() => input.current?.click()}
        >
          <Paperclip className="mr-1.5 h-4 w-4" />
          {busy ? "Loading…" : "Add photos or files"}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        Attach a brief, reference image or finished work. Drag files here to upload, then select a filename to preview it.
      </p>
      <input
        type="file"
        ref={input}
        className="hidden"
        multiple
        aria-label="Choose task attachments"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          void add(files);
        }}
      />
      {(isLoading || busy) && (
        <p role="status" className="flex items-center gap-2 text-xs">
          <Loader2 className="h-4 w-4 animate-spin" />
          {busy ? "Attaching files to task…" : "Loading attachments…"}
        </p>
      )}
      {(error || isError) && (
        <p role="alert" className="text-sm text-destructive">
          {error ||
            "Unable to load attachments. Close and reopen the task to try again."}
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
                  aria-label={`Download ${file.filename}`}
                  onClick={() =>
                    void downloadAttachment(file).catch(() =>
                      toast({
                        variant: "destructive",
                        title: "Unable to load file",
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
                  aria-label={`Delete file ${file.filename}`}
                  onClick={() => {
                    if (
                      window.confirm(
                        `Delete “${file.filename}” from this task?`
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
