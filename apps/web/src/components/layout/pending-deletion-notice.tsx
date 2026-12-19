import { Undo2 } from "lucide-react";
import { useScheduleDeletion } from "@/hooks/useScheduleDeletion";

export function PendingDeletionNotice() {
  const { pending, undo } = useScheduleDeletion();
  if (!pending.length) return null;
  return (
    <div
      className="shrink-0 space-y-1 border-b border-primary/15 bg-primary/5 px-3 py-2"
      role="status"
      aria-live="polite"
    >
      {pending.map((item) => (
        <div
          key={item.key}
          className="flex items-center justify-between gap-3 text-xs"
        >
          <span className="min-w-0 truncate">
            {item.phase === "waiting" ? "Hidden from all views" : "Deleting"}{" "}
            <strong>“{item.title}”</strong>
            {item.phase === "waiting" && " · Deletes in 8 seconds"}
          </span>
          <button
            type="button"
            disabled={item.phase !== "waiting"}
            onClick={() => undo(item.key)}
            className="inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-lg px-2 font-semibold text-primary hover:bg-primary/10 disabled:opacity-50"
          >
            <Undo2 className="h-3.5 w-3.5" /> Undo
          </button>
        </div>
      ))}
    </div>
  );
}
