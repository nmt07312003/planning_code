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
        title: "Action incomplete",
        description:
          error instanceof Error ? error.message : "Please try again.",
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
          "Your description hasn’t been saved. Select Save description to try again."
        );
    });
  const addFiles = (files: File[]) => {
    if (!files.length) return;
    setOpen(true);
    void run(async () => {
      if (details.files.length + files.length > 20)
        throw new Error(
          "Select fewer files. Each roadmap can have up to 20."
        );
      let saved = 0;
      for (const file of files) {
        setProgress(`Uploading ${saved + 1}/${files.length}: ${file.name}`);
        const uploaded = await uploadRoadmapFile(file);
        if (
          !(await onSave((current) => ({
            ...current,
            files: [...current.files, uploaded],
          })))
        ) {
          await removeRoadmapFile(uploaded.id).catch(() => {});
          throw new Error(
            `Saved ${saved}/${files.length} files. The file “${file.name}” couldn’t be attached to the roadmap. Try again.`
          );
        }
        saved++;
      }
      toast({
        title: `Saved ${saved} files to the roadmap`,
        description: "Select a name or thumbnail to preview.",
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
            Roadmap resources
          </span>
          <span className="block text-xs text-muted-foreground">
            {details.files.length
              ? `${details.files.length} files · Open resources`
              : "Keep briefs, plans and reference images here"}
          </span>
        </span>
        <ChevronDown
          className={`h-4 w-4 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open && (
        <div className="max-h-[42dvh] space-y-3 overflow-y-auto border-t border-primary/10 p-4">
          <p className="text-xs leading-relaxed text-muted-foreground">
            These resources apply to the entire roadmap. Add files for individual steps to their own cards.
          </p>
          <label className="block text-xs font-medium">
            Goal and approach
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={20000}
              disabled={working}
              placeholder="Describe the goal, how to use the resources and key milestones…"
              className="mt-1.5 min-h-20 w-full resize-y rounded-xl border border-border bg-background/70 p-3 text-sm font-normal"
            />
          </label>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground">
              {notes !== details.notes ? "Unsaved description" : "Description saved"}
            </span>
            <Button
              size="sm"
              variant="outline"
              disabled={working || notes === details.notes}
              onClick={() => void saveNotes()}
            >
              Save description
            </Button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium">
              Resources · {details.files.length}/20
            </p>
            <Button
              size="sm"
              disabled={working || details.files.length >= 20}
              onClick={() => input.current?.click()}
            >
              <Paperclip className="mr-1.5 h-4 w-4" />
              Add files
            </Button>
          </div>
          <input
            ref={input}
            type="file"
            multiple
            className="hidden"
            aria-label="Select roadmap files"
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
            Drop photos or files here, up to 10 MB each. Large images are optimised before saving.
          </div>
          {details.files.length > 3 && (
            <label className="flex items-center gap-2 rounded-lg border border-border bg-card px-3">
              <Search className="h-4 w-4 text-muted-foreground" />
              <input
                aria-label="Search roadmap files"
                placeholder="Search by filename…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="h-9 min-w-0 flex-1 bg-transparent text-sm outline-none"
              />
            </label>
          )}
          {working && (
            <p role="status" className="text-xs text-primary">
              {progress || "Saving…"}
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
                      aria-label={`Download ${file.filename}`}
                      onClick={() => void run(() => downloadRoadmapFile(file))}
                    >
                      <Download className="h-4 w-4" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      disabled={working}
                      aria-label={`Remove file ${file.filename}`}
                      onClick={() => {
                        if (
                          window.confirm(
                            `Remove “${file.filename}” from this roadmap?`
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
                ? "No matching files."
                : "Add a brief or reference image to this roadmap to get started."}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
