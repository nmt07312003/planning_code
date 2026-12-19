import * as React from "react";
import { Check } from "lucide-react";
import { cn, formatDuration } from "@/lib/utils";
import { StickerArt } from "@/components/stickers";
import { isZeroDuration, parseDuration } from "@/lib/parse-duration";

const PRESETS = [5, 10, 15, 20, 25, 30, 45, 60, 90, 120, 180, 240];

function presetLabel(mins: number): string {
  const hours = Math.floor(mins / 60);
  const rest = mins % 60;
  return !hours
    ? `${mins} min`
    : rest
      ? `${hours} hours ${rest}`
      : `${hours} hours`;
}

interface DurationPickerProps {
  value: number | null | undefined;
  onChange: (mins: number | null) => void;
  /** Header text, e.g. "Dự kiến" or "Thực tế". */
  label?: string;
  /** Key that opens this picker, shown beside the label. */
  shortcut?: string;
  /** Enter on an unchanged value: nothing to save, just close. */
  onClose?: () => void;
}

/**
 * The one time picker, Sunsama-style: the current value sits in an editable
 * field (type "45", "1:15" or "1.5h", Enter saves), common lengths below
 * with the current one checked, and Clear. Used for planned and actual
 * time on cards, in the task modal and in focus mode.
 */
export function DurationPicker({
  value,
  onChange,
  label = "Planned",
  shortcut,
  onClose,
}: DurationPickerProps) {
  const initial = value ? formatDuration(value) : "";
  const [draft, setDraft] = React.useState(initial);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const id = React.useId();

  // Select the value so typing replaces it, like Sunsama.
  React.useEffect(() => {
    const frame = requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  const edited = draft.trim() !== initial;
  const parsed = parseDuration(draft);
  const clears = isZeroDuration(draft);
  const invalid = edited && draft.trim() !== "" && parsed === null && !clears;

  const save = () => {
    if (!edited) return onClose?.();
    if (clears || draft.trim() === "") onChange(null);
    else if (parsed !== null) onChange(parsed);
  };

  return (
    <div
      className="w-64 max-w-[calc(100vw-32px)]"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="px-3 pb-2 pt-2.5">
        <div className="flex items-center gap-2">
          <StickerArt name="alarm" size={28} />
          <label
            className="flex-1 text-sm font-medium text-foreground"
            htmlFor={id}
          >
            {label}
          </label>
          {shortcut && (
            <kbd className="rounded border border-border/60 px-1 font-sans text-[10px] leading-4 text-muted-foreground">
              {shortcut}
            </kbd>
          )}
        </div>
        <div className="mt-2 flex items-center gap-2">
          <input
            ref={inputRef}
            id={id}
            value={draft}
            inputMode="text"
            autoComplete="off"
            placeholder="0:00"
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                e.preventDefault();
                save();
              }
            }}
            aria-invalid={invalid}
            className={cn(
              "mt-1 w-full border-b-2 bg-transparent pb-0.5 text-lg font-semibold tabular-nums outline-hidden transition-colors placeholder:text-muted-foreground/40",
              invalid
                ? "border-destructive text-destructive"
                : "border-border/60 focus:border-primary"
            )}
          />
          <button
            type="button"
            onClick={save}
            disabled={!edited || invalid}
            className="min-h-9 rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground disabled:opacity-40"
          >
            Save
          </button>
        </div>
        <p
          className={cn(
            "mt-2 min-h-4 text-xs leading-4",
            invalid ? "text-destructive" : "text-muted-foreground"
          )}
          aria-live="polite"
        >
          {invalid
            ? "Try 45, 1:30 or 1.5h"
            : edited
              ? `${clears || !draft.trim() ? "Clear duration" : presetLabel(parsed!)} · Enter to save`
              : "Enter 45, 1:30 or 1.5h"}
        </p>
      </div>
      <div className="grid max-h-60 grid-cols-2 gap-1.5 overflow-y-auto overscroll-contain border-t border-border/60 p-2">
        {PRESETS.map((mins) => (
          <button
            key={mins}
            type="button"
            onClick={() => onChange(mins)}
            aria-pressed={value === mins}
            className={cn(
              "flex min-h-9 w-full items-center justify-between rounded-lg px-3 py-2 text-sm transition-colors hover:bg-accent",
              value === mins
                ? "bg-pastel-violet font-medium text-pastel-violet-fg"
                : "bg-muted/40 text-foreground"
            )}
          >
            {presetLabel(mins)}
            {value === mins && <Check className="h-3.5 w-3.5 text-primary" />}
          </button>
        ))}
      </div>
      {value ? (
        <button
          type="button"
          onClick={() => onChange(null)}
          className="w-full border-t border-border/60 px-3 py-2 text-left text-[13px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        >
          Delete {label.toLowerCase()}
        </button>
      ) : null}
    </div>
  );
}
