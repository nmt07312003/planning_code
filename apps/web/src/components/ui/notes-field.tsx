import * as React from "react";
import { cn } from "@/lib/utils";
import { RichTextEditor } from "@/components/ui/rich-text-editor.lazy";
import { HtmlContent } from "@/components/ui/html-content";

interface NotesFieldProps {
  notes: string;
  onChange: (value: string) => void;
  onBlur: () => void;
  onUploadingChange?: (uploading: boolean) => void;
  placeholder?: string;
  minHeight?: string;
}

/**
 * Rich notes field with click-to-edit functionality.
 * Shows rendered HTML content when not editing, Tiptap editor when editing.
 * Used by both task modal and time block editor for consistent UX.
 */
export function NotesField({
  notes,
  onChange,
  onBlur,
  onUploadingChange,
  placeholder = "Add notes…",
  minHeight = "60px",
}: NotesFieldProps) {
  const [uploading, setUploading] = React.useState(false);
  const [isEditing, setIsEditing] = React.useState(false);
  const containerRef = React.useRef<HTMLDivElement>(null);

  // Handle blur with relatedTarget check to avoid premature close
  // when clicking toolbar buttons inside the editor
  const handleBlur = React.useCallback(
    (e: React.FocusEvent) => {
      // Check if the new focus target is still within this component
      const relatedTarget = e.relatedTarget as Node | null;
      if (containerRef.current?.contains(relatedTarget)) {
        // Focus is still inside the editor (e.g., clicked toolbar button)
        return;
      }
      // Focus left the component - save and close
      onBlur();
      // Keep the editor mounted while file pickers or preview dialogs have focus.
    },
    [onBlur]
  );

  if (isEditing) {
    return (
      <div ref={containerRef} onBlur={handleBlur}>
        <RichTextEditor
          value={notes}
          onUploadingChange={(value) => {
            setUploading(value);
            onUploadingChange?.(value);
          }}
          onChange={onChange}
          placeholder={placeholder}
          minHeight={minHeight}
          autoFocus
          variant="plain"
        />
        <button
          type="button"
          disabled={uploading}
          onClick={() => {
            onBlur();
            setIsEditing(false);
          }}
          className="mt-2 rounded-lg bg-primary/10 px-3 py-1.5 text-xs font-medium text-primary disabled:opacity-50"
        >
          {uploading ? "Uploading files…" : "Done editing notes"}
        </button>
      </div>
    );
  }

  return (
    <div
      onClick={() => setIsEditing(true)}
      className={cn(
        "cursor-text px-2 py-1.5",
        !notes && "text-muted-foreground"
      )}
      style={{ minHeight }}
    >
      {notes ? (
        <HtmlContent html={notes} className="text-[15px]" />
      ) : (
        <span className="text-[15px] text-muted-foreground">{placeholder}</span>
      )}
    </div>
  );
}
