import { useEffect, useRef, useState } from "react";
import {
  FileText,
  Paperclip,
  Download,
  Trash2,
  ChevronDown,
  Search,
} from "lucide-react";
import type { RoadmapDetails } from "@open-sunsama/types";
import { Button } from "@/components/ui/button";
import { AttachmentCard } from "@/components/ui/attachment-preview";
import { toast } from "@/hooks/use-toast";
import {
  uploadRoadmapFile,
  downloadRoadmapFile,
  removeRoadmapFile,
} from "@/lib/roadmap-files";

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
  const [progress, setProgress] = useState("");
  const [open, setOpen] = useState(details.files.length > 0);
  const [query, setQuery] = useState("");
  const busy = useRef(false);
  const input = useRef<HTMLInputElement>(null);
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
      setProgress("");
    }
  }
  const saveNotes = () =>
    run(async () => {
      if (!(await onSave((current) => ({ ...current, notes }))))
        throw new Error(
          "Mô tả vẫn chưa lưu. Bạn bấm Lưu mô tả để thử lại nhé."
        );
    });
  const addFiles = (files: File[]) => {
    if (!files.length) return;
    setOpen(true);
    void run(async () => {
      if (details.files.length + files.length > 20)
        throw new Error(
          "Mỗi lộ trình tối đa 20 tệp. Bạn hãy chọn ít tệp hơn nhé."
        );
      let saved = 0;
      for (const file of files) {
        setProgress(`Đang tải ${saved + 1}/${files.length}: ${file.name}`);
        const uploaded = await uploadRoadmapFile(file);
        if (
          !(await onSave((current) => ({
            ...current,
            files: [...current.files, uploaded],
          })))
        ) {
          await removeRoadmapFile(uploaded.id).catch(() => {});
          throw new Error(
            `Đã lưu ${saved}/${files.length} tệp. Tệp “${file.name}” chưa được gắn vào lộ trình; bạn thử lại nhé.`
          );
        }
        saved++;
      }
      toast({
        title: `Đã lưu ${saved} tài liệu vào lộ trình`,
        description: "Bấm tên hoặc hình thu nhỏ để mở xem ngay.",
      });
    });
  };
  const visible = details.files.filter((file) =>
    file.filename.toLocaleLowerCase().includes(query.toLocaleLowerCase())
  );
  return (
    <section className="rounded-2xl border border-primary/15 bg-gradient-to-br from-primary/5 to-card shadow-sm">
      <button
        type="button"
        className="flex min-h-12 w-full items-center gap-3 px-4 py-3 text-left hover:bg-primary/5"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <span className="rounded-xl bg-primary/10 p-2 text-primary">
          <FileText className="h-4 w-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">
            Tài liệu tham khảo của lộ trình
          </span>
          <span className="block text-xs text-muted-foreground">
            {details.files.length
              ? `${details.files.length} tệp · Bấm để mở kho tài liệu`
              : "Đề bài, kế hoạch, ảnh tham khảo — lưu ở đây để xem lại"}
          </span>
        </span>
        <ChevronDown
          className={`h-4 w-4 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open && (
        <div className="max-h-[42dvh] space-y-3 overflow-y-auto border-t border-primary/10 p-4">
          <p className="text-xs leading-relaxed text-muted-foreground">
            Tài liệu ở đây dùng cho cả lộ trình. Đề bài, ảnh minh họa hoặc kết
            quả của một bước cụ thể thì thêm trong thẻ của bước đó.
          </p>
          <label className="block text-xs font-medium">
            Mục tiêu & cách thực hiện
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={20000}
              disabled={working}
              placeholder="Mục tiêu của lộ trình, cách dùng tài liệu, các mốc cần nhớ…"
              className="mt-1.5 min-h-20 w-full resize-y rounded-xl border border-border bg-background/70 p-3 text-sm font-normal"
            />
          </label>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground">
              {notes !== details.notes ? "Mô tả chưa lưu" : "Mô tả đã lưu"}
            </span>
            <Button
              size="sm"
              variant="outline"
              disabled={working || notes === details.notes}
              onClick={() => void saveNotes()}
            >
              Lưu mô tả
            </Button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium">
              Kho tài liệu · {details.files.length}/20
            </p>
            <Button
              size="sm"
              disabled={working || details.files.length >= 20}
              onClick={() => input.current?.click()}
            >
              <Paperclip className="mr-1.5 h-4 w-4" />
              Thêm tài liệu
            </Button>
          </div>
          <input
            ref={input}
            type="file"
            multiple
            className="hidden"
            aria-label="Chọn tài liệu lộ trình"
            accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.md,.json,.zip,.jpg,.jpeg,.png,.gif,.webp,.mp4,.webm,.mov"
            onChange={(e) => {
              const files = Array.from(e.target.files ?? []);
              e.target.value = "";
              addFiles(files);
            }}
          />
          <div
            className="rounded-xl border-2 border-dashed border-primary/20 bg-card/50 p-3 text-center text-xs text-muted-foreground"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              if (!working) addFiles(Array.from(e.dataTransfer.files));
            }}
          >
            Kéo thả ảnh hoặc tệp vào đây · tối đa 10 MB/tệp. Ảnh lớn được làm
            nhẹ trước khi lưu.
          </div>
          {details.files.length > 3 && (
            <label className="flex items-center gap-2 rounded-lg border border-border bg-card px-3">
              <Search className="h-4 w-4 text-muted-foreground" />
              <input
                aria-label="Tìm tài liệu lộ trình"
                placeholder="Tìm theo tên tài liệu…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="h-9 min-w-0 flex-1 bg-transparent text-sm outline-none"
              />
            </label>
          )}
          {working && (
            <p role="status" className="text-xs text-primary">
              {progress || "Đang lưu…"}
            </p>
          )}
          <div className="grid gap-2 sm:grid-cols-2">
            {visible.map((file) => (
              <AttachmentCard
                key={file.id}
                file={{ ...file, url: `/roadmap-files/${file.id}` }}
                actions={
                  <div className="flex shrink-0 flex-col">
                    <Button
                      size="icon"
                      variant="ghost"
                      disabled={working}
                      aria-label={`Tải xuống ${file.filename}`}
                      onClick={() => void run(() => downloadRoadmapFile(file))}
                    >
                      <Download className="h-4 w-4" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      disabled={working}
                      aria-label={`Gỡ tệp ${file.filename}`}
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
                            )
                              await removeRoadmapFile(file.id);
                          });
                      }}
                    >
                      <Trash2 className="h-4 w-4 text-muted-foreground" />
                    </Button>
                  </div>
                }
              />
            ))}
          </div>
          {!visible.length && (
            <p className="py-2 text-sm text-muted-foreground">
              {query
                ? "Không có tài liệu khớp tên này."
                : "Chưa có tài liệu. Thêm một đề bài hoặc ảnh tham khảo để dùng cho lộ trình này nhé."}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
