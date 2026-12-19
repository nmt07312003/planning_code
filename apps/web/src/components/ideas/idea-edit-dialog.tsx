import * as React from "react";
import { Check, Clock, ChevronDown } from "lucide-react";
import type { Idea, TaskPriority } from "@open-sunsama/types";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  Label,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui";
import { PriorityIcon, PRIORITY_LABELS } from "@/components/ui/priority-badge";
import { RichTextEditor } from "@/components/ui/rich-text-editor.lazy";
import { cn, TIME_PRESETS, formatTimeDisplayCompact } from "@/lib/utils";
import { useUpdateIdea } from "@/hooks/useIdeas";
import { hasRichTextContent } from "@/lib/attachment-preview";
import { toast } from "@/hooks/use-toast";
import { useReviewJournal } from "@/hooks/useReviewJournal";
import { IdeaSubtaskList } from "./idea-subtask-list";

const PRIORITIES: TaskPriority[] = ["P0", "P1", "P2", "P3"];

interface IdeaEditDialogProps {
  boardId: string;
  idea: Idea;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Idea editor — a richer, mostly-live editor that mirrors the task modal:
 * completion checkbox + title (saved on blur), live subtasks, and rich
 * notes (saved on close).
 */
export function IdeaEditDialog({
  boardId,
  idea,
  open,
  onOpenChange,
}: IdeaEditDialogProps) {
  const [title, setTitle] = React.useState(idea.title);
  const [notes, setNotes] = React.useState(idea.notes ?? "");
  const updateIdea = useUpdateIdea(boardId);
  const {
    journal,
    save: saveJournal,
    isSaving: dateSaving,
  } = useReviewJournal();
  const [plannedDate, setPlannedDate] = React.useState(
    journal.roadmapDates[idea.id] ?? ""
  );
  const [uploading, setUploading] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const savingRef = React.useRef(false);

  React.useEffect(() => {
    if (open) {
      setTitle(idea.title);
      setNotes(idea.notes ?? "");
      setPlannedDate(journal.roadmapDates[idea.id] ?? "");
    }
  }, [open, idea.id]);

  const isCompleted = !!idea.completedAt;

  const saveTitle = () => {
    const trimmed = title.trim();
    if (!trimmed) {
      setTitle(idea.title);
      return;
    }
    if (trimmed !== idea.title) {
      updateIdea.mutate({ id: idea.id, input: { title: trimmed } });
    }
  };

  const handleOpenChange = async (next: boolean) => {
    if (next) {
      onOpenChange(true);
      return;
    }
    if (uploading) {
      toast({ title: "Wait for uploads to finish before saving" });
      return;
    }
    if (savingRef.current) return;
    const cleaned = hasRichTextContent(notes) ? notes : "";
    const nextTitle = title.trim() || idea.title;
    savingRef.current = true;
    setSaving(true);
    try {
      if (cleaned !== (idea.notes ?? "") || nextTitle !== idea.title)
        await updateIdea.mutateAsync({
          id: idea.id,
          input: { title: nextTitle, notes: cleaned || null },
        });
      if (plannedDate !== (journal.roadmapDates[idea.id] ?? ""))
        await saveJournal((current) => {
          const roadmapDates = { ...current.roadmapDates };
          if (plannedDate) roadmapDates[idea.id] = plannedDate;
          else delete roadmapDates[idea.id];
          return { ...current, roadmapDates };
        });
      onOpenChange(false);
    } catch {
      toast({
        variant: "destructive",
        title: "Unable to save this step",
        description: "Your changes are still here. Try saving again.",
      });
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const setPriority = (priority: TaskPriority) => {
    updateIdea.mutate({ id: idea.id, input: { priority } });
  };

  const setEstimate = (mins: number | null) => {
    updateIdea.mutate({ id: idea.id, input: { estimatedMins: mins } });
  };

  const toggleComplete = () => {
    updateIdea.mutate({
      id: idea.id,
      input: { completedAt: isCompleted ? null : new Date() },
    });
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="flex max-h-[90dvh] w-[calc(100vw-24px)] max-w-lg flex-col gap-0 overflow-hidden p-0">
        <DialogTitle className="sr-only">Edit idea</DialogTitle>

        {/* Header: checkbox + title */}
        <div className="flex shrink-0 items-start gap-3 px-5 pb-3 pt-5">
          <button
            type="button"
            onClick={toggleComplete}
            aria-checked={isCompleted}
            role="checkbox"
            className={cn(
              "mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-[1.5px] transition-all",
              isCompleted
                ? "border-primary bg-primary text-primary-foreground"
                : "border-muted-foreground/40 hover:border-primary"
            )}
          >
            {isCompleted && <Check className="h-3 w-3" strokeWidth={3} />}
          </button>
          <textarea
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={saveTitle}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                (e.target as HTMLTextAreaElement).blur();
              }
            }}
            rows={1}
            placeholder="Idea name"
            className={cn(
              "mt-0.5 min-w-0 flex-1 resize-none border-none bg-transparent p-0 pr-6 text-lg font-semibold outline-hidden focus:ring-0",
              isCompleted && "text-muted-foreground line-through"
            )}
          />
        </div>

        {/* Property bar: priority + estimate (saved immediately) */}
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-t border-border/40 px-5 py-3">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="h-8 gap-1.5 px-2.5 text-sm font-normal"
              >
                <PriorityIcon priority={idea.priority} />
                <span>{PRIORITY_LABELS[idea.priority]}</span>
                <ChevronDown className="h-3 w-3 opacity-50" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-32">
              {PRIORITIES.map((p) => (
                <DropdownMenuItem
                  key={p}
                  onClick={() => setPriority(p)}
                  className={cn(
                    "gap-2 text-sm",
                    idea.priority === p && "bg-accent"
                  )}
                >
                  <PriorityIcon priority={p} />
                  <span>{PRIORITY_LABELS[p]}</span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className={cn(
                  "h-8 gap-1.5 px-2.5 text-sm font-normal",
                  idea.estimatedMins == null && "text-muted-foreground"
                )}
              >
                <Clock className="h-3.5 w-3.5" />
                <span>
                  {formatTimeDisplayCompact(idea.estimatedMins) || "Estimated time"}
                </span>
                <ChevronDown className="h-3 w-3 opacity-50" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-32">
              {TIME_PRESETS.map((preset) => (
                <DropdownMenuItem
                  key={preset.value}
                  onClick={() => setEstimate(parseInt(preset.value, 10))}
                  className={cn(
                    "text-sm",
                    idea.estimatedMins === parseInt(preset.value, 10) &&
                      "bg-accent"
                  )}
                >
                  {preset.label}
                </DropdownMenuItem>
              ))}
              {idea.estimatedMins != null && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={() => setEstimate(null)}
                    className="text-sm text-muted-foreground"
                  >
                    Delete
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <label className="block shrink-0 border-t border-border/40 px-5 py-3 text-xs font-medium">
          Target completion date
          <input
            aria-label="Target date for this step"
            type="date"
            value={plannedDate}
            onChange={(e) => setPlannedDate(e.target.value)}
            disabled={saving || dateSaving}
            className="mt-1.5 block h-9 max-w-full rounded-lg border border-border bg-background px-2 text-sm"
          />
          <span className="mt-1 block font-normal leading-5 text-muted-foreground">
            Select Save and close to apply. Steps still open after this date appear in Daily review. Leave blank for no deadline.
          </span>
        </label>
        {/* Body: subtasks + notes */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto border-t border-border/40 px-5 py-4">
          <div className="space-y-1.5">
            <Label className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Subtask
            </Label>
            <IdeaSubtaskList ideaId={idea.id} />
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Step details and attachments
            </Label>
            <RichTextEditor
              uploadScope="roadmap"
              onUploadingChange={setUploading}
              value={notes}
              onChange={setNotes}
              placeholder="Describe this step and attach a brief, reference images or results…"
              minHeight="120px"
            />
          </div>
        </div>
        <div className="flex shrink-0 items-center justify-between gap-3 border-t border-border/50 bg-primary/5 px-5 py-3">
          <p className="text-xs text-muted-foreground">
            Photos and files are saved with this step.
          </p>
          <Button
            size="sm"
            disabled={saving || uploading || dateSaving}
            onClick={() => void handleOpenChange(false)}
          >
            {uploading ? "Uploading files…" : saving ? "Saving…" : "Save and close"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
