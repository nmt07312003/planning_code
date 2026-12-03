import * as React from "react";
import { format, isSameDay } from "date-fns";
import { vi } from "date-fns/locale";
import {
  CalendarDays,
  Clock,
  MapPin,
  Plus,
  AlignLeft,
  Pencil,
  Trash2,
  Loader2,
  Repeat,
  Video,
  Users,
} from "lucide-react";
import type {
  CalendarEvent,
  CalendarEventAttendee,
  CalendarRsvpResponse,
} from "@open-sunsama/types";
import { cn } from "@/lib/utils";
import {
  Button,
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  Input,
  Textarea,
  Label,
  Switch,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui";
import {
  useUpdateCalendarEvent,
  useDeleteCalendarEvent,
  useRespondToCalendarEvent,
} from "@/hooks/useCalendars";
import { toast } from "@/hooks/use-toast";
import { HtmlContent } from "@/components/ui/html-content";
import { timePattern } from "@/lib/time-format";

interface CalendarEventDetailSheetProps {
  event: CalendarEvent | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /**
   * Optional handler invoked when the user clicks "Create task from
   * event". The parent typically opens the AddTaskModal pre-filled with
   * the event title and a scheduledDate matching the event's start.
   */
  onCreateTask?: (event: CalendarEvent) => void;
  /**
   * The from/to range the event is currently visible in. Required for
   * the optimistic-update path so the right cache key is targeted.
   */
  rangeFrom: string;
  rangeTo: string;
  /**
   * Whether the calendar this event lives on is read-only. We pull this
   * from the calendar metadata and pass it down so the edit affordances
   * are hidden for events the user can't actually mutate (subscribed
   * calendars, holidays, etc.).
   */
  calendarReadOnly?: boolean;
  /**
   * Provider name (e.g. "google", "outlook", "icloud") for the
   * event's calendar — used to branch the recurring-event
   * disclosure copy. Google and Outlook treat a PATCH on an
   * instance id as an exception (this instance only), but iCloud's
   * CalDAV PUT replaces the whole VEVENT including RRULE → the
   * change hits the entire series. Without this prop the
   * disclosure would lie to iCloud users.
   */
  calendarProvider?: string;
}

function hexToRgba(hex: string, alpha: number): string {
  const cleanHex = hex.replace("#", "");
  const r = parseInt(cleanHex.substring(0, 2), 16);
  const g = parseInt(cleanHex.substring(2, 4), 16);
  const b = parseInt(cleanHex.substring(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) {
    return `rgba(107, 114, 128, ${alpha})`;
  }
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function formatEventTime(event: CalendarEvent): string {
  const start = new Date(event.startTime);
  const end = new Date(event.endTime);

  if (event.isAllDay) {
    // All-day events are stored at UTC midnight; their "calendar date"
    // is the UTC date portion. End is exclusive (next-day midnight).
    const startDateStr = start.toISOString().slice(0, 10);
    const endDateStr = end.toISOString().slice(0, 10);
    if (startDateStr === endDateStr) {
      return format(start, "EEEE, d MMMM, yyyy", { locale: vi });
    }
    const inclusiveEnd = new Date(end.getTime() - 24 * 60 * 60 * 1000);
    if (startDateStr === inclusiveEnd.toISOString().slice(0, 10)) {
      return format(start, "EEEE, d MMMM, yyyy", { locale: vi });
    }
    return `${format(start, "d/M/yyyy", { locale: vi })} → ${format(inclusiveEnd, "d/M/yyyy", { locale: vi })}`;
  }

  if (isSameDay(start, end)) {
    return `${format(start, "EEEE, d MMMM, yyyy", { locale: vi })} · ${format(start, timePattern())} – ${format(end, timePattern())}`;
  }
  return `${format(start, `d/M, ${timePattern()}`, { locale: vi })} → ${format(end, `d/M, ${timePattern()}`, { locale: vi })}`;
}

/**
 * <input type="datetime-local"> takes a "YYYY-MM-DDTHH:mm" string in the
 * USER's local timezone — no timezone offset. We have a real Date; pull
 * its local components and format.
 */
function toLocalInputValue(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * Reverse of `toLocalInputValue` — datetime-local input is local time.
 * `new Date("YYYY-MM-DDTHH:mm")` parses as local already, so we can
 * delegate to the Date constructor.
 */
function fromLocalInputValue(s: string): Date {
  return new Date(s);
}

/**
 * For all-day inputs we use type="date" which gives a "YYYY-MM-DD"
 * string. We project that back to UTC midnight so the value matches
 * the iCal storage convention.
 */
function fromAllDayInputValue(s: string): Date {
  // s is "YYYY-MM-DD"; appending Z gives an ISO UTC midnight.
  return new Date(`${s}T00:00:00Z`);
}

function toAllDayInputValue(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/**
 * UTC midnight projection of *today's local date* — used as the default
 * value for an empty all-day input when toggling. We pick today as the
 * sensible default if no value is present.
 */
function localMidnightTodayUtc(): Date {
  const now = new Date();
  return new Date(
    Date.UTC(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0)
  );
}

const LOOKS_LIKE_HTML = /<\/?[a-z][\s\S]*?>/i;

/**
 * Detects whether `value` is provider-supplied HTML or plain text, and
 * returns sanitizer-ready HTML in either case.
 *
 * Google Calendar's API returns event descriptions as rich HTML with
 * tags like `<br>`, `<a href="...">`, `<b>`, plus `&nbsp;` entities.
 * Outlook is similar. iCloud and manually-typed descriptions are
 * usually plain text. Rendering Google's HTML as JSX text turns every
 * `<br/>` into the literal string `<br/>` on screen — confirmed visual
 * bug in the user-reported screenshot.
 *
 * Heuristic: if any tag-like substring (`<...>`) is present, treat it
 * as HTML. Otherwise escape the text and convert linebreaks to `<br>`,
 * then auto-link bare URLs so users can click through. The downstream
 * `HtmlContent` component runs DOMPurify before rendering, so even if
 * the heuristic mis-classifies plain text as HTML, no script tags or
 * event handlers can leak through.
 */
function descriptionToHtml(value: string): string {
  if (!value) return "";
  if (LOOKS_LIKE_HTML.test(value)) return value;
  // Plain text path: escape HTML, convert newlines, then auto-link URLs.
  const escaped = value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\n/g, "<br>");
  return autoLink(escaped);
}

/**
 * Replace bare http(s) URLs with anchor tags. Only operates on already-
 * HTML-escaped text so the regex can't match inside an attribute value.
 * Trailing punctuation (`,`, `.`, `)`, `]`, `;`) is excluded from the
 * URL so `visit https://example.com.` doesn't link the trailing dot.
 */
function autoLink(escapedHtml: string): string {
  return escapedHtml.replace(
    /\bhttps?:\/\/[^\s<>"'`]+[^\s<>"'`,.;:!?)\]]/gi,
    (url) =>
      `<a href="${url}" target="_blank" rel="noopener noreferrer">${url}</a>`
  );
}

/**
 * Plain-text view of a provider description for the edit textarea, so the
 * user edits words instead of Google's `<br>` and `<i>` markup.
 */
function descriptionToPlainText(value: string): string {
  if (!value || !LOOKS_LIKE_HTML.test(value)) return value;
  const withBreaks = value
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h[1-6])>/gi, "\n");
  const doc = new DOMParser().parseFromString(withBreaks, "text/html");
  return (doc.body.textContent ?? "").replace(/\n{3,}/g, "\n\n").trim();
}

/**
 * Turns edited plain text back into the format the event came in with:
 * HTML descriptions get escaped text with `<br>` line breaks and links,
 * plain-text descriptions stay plain.
 */
function plainTextToDescription(text: string, original: string): string {
  if (!LOOKS_LIKE_HTML.test(original)) return text;
  const escaped = text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\n/g, "<br>");
  return autoLink(escaped);
}

interface EditableState {
  title: string;
  description: string;
  location: string;
  isAllDay: boolean;
  /** datetime-local string for timed events; date string for all-day */
  start: string;
  /** datetime-local string for timed events; date string for all-day */
  end: string;
}

function buildInitialState(event: CalendarEvent): EditableState {
  const start = new Date(event.startTime);
  const end = new Date(event.endTime);
  return {
    title: event.title,
    description: descriptionToPlainText(event.description ?? ""),
    location: event.location ?? "",
    isAllDay: event.isAllDay,
    start: event.isAllDay
      ? toAllDayInputValue(start)
      : toLocalInputValue(start),
    end: event.isAllDay
      ? toAllDayInputValue(
          // For all-day, the input shows the LAST inclusive day (not the
          // exclusive next-day boundary the storage uses). Subtract 1d.
          new Date(end.getTime() - 24 * 60 * 60 * 1000)
        )
      : toLocalInputValue(end),
  };
}

/**
 * Detail sheet for an external calendar event with read + edit modes.
 *
 * View mode shows: title, time, location, description, calendar (color),
 * response status, and the secondary actions ("Mở trong ứng dụng lịch",
 * "Tạo công việc từ sự kiện"). For editable calendars an "Sửa" button
 * flips the sheet into edit mode.
 *
 * Edit mode swaps in form controls for title, all-day toggle, start +
 * end, location, description. Save writes through to the upstream
 * provider; Cancel discards. Delete (with confirmation) sends a DELETE
 * upstream and clears the local row.
 */
export function CalendarEventDetailSheet({
  event,
  open,
  onOpenChange,
  onCreateTask,
  rangeFrom,
  rangeTo,
  calendarReadOnly = false,
  calendarProvider,
}: CalendarEventDetailSheetProps) {
  // Render nothing until first open so the sheet doesn't allocate DOM
  // before a user actually clicks an event.
  const seenOpenRef = React.useRef(false);
  if (open) seenOpenRef.current = true;

  const [isEditing, setIsEditing] = React.useState(false);
  const [editState, setEditState] = React.useState<EditableState | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = React.useState(false);

  const updateMutation = useUpdateCalendarEvent();
  const deleteMutation = useDeleteCalendarEvent();
  const rsvpMutation = useRespondToCalendarEvent();
  // The sheet holds the event as it was when opened, so track the answer
  // here to show it at once and put it back if the provider refuses.
  const [rsvpStatus, setRsvpStatus] = React.useState(event?.responseStatus);
  React.useEffect(() => {
    setRsvpStatus(event?.responseStatus);
  }, [event?.id, event?.responseStatus]);
  const handleRsvp = (response: CalendarRsvpResponse) => {
    const previous = rsvpStatus;
    setRsvpStatus(response);
    if (event && !rsvpMutation.isPending) {
      rsvpMutation.mutate(
        { id: event.id, response },
        { onError: () => setRsvpStatus(previous) }
      );
    }
  };

  // When the sheet opens for a new event, reset edit state to view mode
  // and seed the editable values from the event.
  React.useEffect(() => {
    if (open && event) {
      setIsEditing(false);
      setEditState(buildInitialState(event));
    }
  }, [open, event?.id]);

  if (!seenOpenRef.current) return null;

  const color = event?.calendar?.color ?? "#6B7280";
  const calendarName = event?.calendar?.name ?? "Lịch bên ngoài";
  const canEdit = !!event && !calendarReadOnly;

  const handleCreateTask = () => {
    if (event && onCreateTask) {
      onCreateTask(event);
      onOpenChange(false);
    }
  };

  const handleStartEdit = () => {
    if (event) {
      setEditState(buildInitialState(event));
      setIsEditing(true);
    }
  };

  const handleCancelEdit = () => {
    setIsEditing(false);
    if (event) setEditState(buildInitialState(event));
  };

  const handleSave = async () => {
    if (!event || !editState) return;
    const trimmedTitle = editState.title.trim();
    if (!trimmedTitle) {
      toast({
        variant: "destructive",
        title: "Cần nhập tiêu đề",
        description: "Sự kiện phải có tiêu đề.",
      });
      return;
    }
    let startDate: Date;
    let endDate: Date;
    if (editState.isAllDay) {
      startDate = fromAllDayInputValue(editState.start);
      // Storage convention: end is the day AFTER the last covered day.
      const inclusiveEnd = fromAllDayInputValue(editState.end);
      endDate = new Date(inclusiveEnd.getTime() + 24 * 60 * 60 * 1000);
    } else {
      startDate = fromLocalInputValue(editState.start);
      endDate = fromLocalInputValue(editState.end);
    }
    if (
      Number.isNaN(startDate.getTime()) ||
      Number.isNaN(endDate.getTime())
    ) {
      toast({
        variant: "destructive",
        title: "Ngày không hợp lệ",
        description: "Vui lòng nhập ngày bắt đầu và kết thúc hợp lệ.",
      });
      return;
    }
    if (endDate <= startDate) {
      toast({
        variant: "destructive",
        title: "Giờ kết thúc phải sau giờ bắt đầu",
        description: "Giờ kết thúc của sự kiện phải sau giờ bắt đầu.",
      });
      return;
    }

    try {
      // The textarea holds a plain-text view of the description. Skip the
      // patch when it wasn't touched so the provider's original HTML
      // (links, formatting) survives an edit to the time or title.
      const originalDescription = event.description ?? "";
      const descriptionUnchanged =
        editState.description === descriptionToPlainText(originalDescription);
      await updateMutation.mutateAsync({
        id: event.id,
        rangeFrom,
        rangeTo,
        patch: {
          title: trimmedTitle,
          ...(descriptionUnchanged
            ? {}
            : {
                description:
                  plainTextToDescription(
                    editState.description.trim(),
                    originalDescription
                  ) || null,
              }),
          location: editState.location.trim() || null,
          startTime: startDate,
          endTime: endDate,
          isAllDay: editState.isAllDay,
          // Use the browser's local TZ for timed events. iCal/Google
          // accept this and the user expects "I edited at 3pm local"
          // to round-trip as 3pm local on other devices.
          ...(editState.isAllDay
            ? {}
            : {
                timezone:
                  Intl.DateTimeFormat().resolvedOptions().timeZone,
              }),
        },
      });
      toast({ title: "Đã cập nhật sự kiện" });
      setIsEditing(false);
    } catch {
      // Mutation hook already toasted the error and rolled back state.
    }
  };

  const handleDelete = async () => {
    if (!event) return;
    try {
      await deleteMutation.mutateAsync({
        id: event.id,
        rangeFrom,
        rangeTo,
      });
      toast({ title: "Đã xóa sự kiện" });
      setConfirmDeleteOpen(false);
      onOpenChange(false);
    } catch {
      // hook handles toast + rollback
    }
  };

  const isMutating = updateMutation.isPending || deleteMutation.isPending;

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent className="w-full sm:max-w-md overflow-y-auto">
          <SheetHeader className="space-y-3">
            <div className="flex items-start gap-2">
              <div
                className="mt-1 h-3 w-3 shrink-0 rounded-full"
                style={{ backgroundColor: color }}
                aria-hidden
              />
              {isEditing && editState ? (
                <Input
                  value={editState.title}
                  onChange={(e) =>
                    setEditState({ ...editState, title: e.target.value })
                  }
                  placeholder="Tiêu đề sự kiện"
                  className="h-9 text-base font-semibold"
                  disabled={isMutating}
                  autoFocus
                />
              ) : (
                <SheetTitle className="text-base font-semibold leading-snug">
                  {event?.title || "Sự kiện không tên"}
                </SheetTitle>
              )}
            </div>
            <div
              className="flex items-center gap-1.5 rounded px-2 py-1 text-xs font-medium"
              style={{ backgroundColor: hexToRgba(color, 0.1) }}
            >
              <CalendarDays
                className="h-3 w-3"
                style={{ color }}
                aria-hidden
              />
              <span style={{ color: hexToRgba(color, 1) }}>{calendarName}</span>
              {rsvpStatus && (
                <span className="ml-auto text-muted-foreground">
                  {rsvpStatus === "accepted" && "Going"}
                  {rsvpStatus === "declined" && "Declined"}
                  {rsvpStatus === "tentative" && "Có thể"}
                  {rsvpStatus === "needsAction" && "Awaiting reply"}
                </span>
              )}
            </div>
          </SheetHeader>

          {event && (
            <div className="mt-6 space-y-5">
              {/* Recurring-event disclosure. Behavior diverges by
                  provider:
                    - Google / Outlook: PATCH/DELETE on an instance id
                      creates an exception → "this instance only".
                    - iCloud (CalDAV): PUT replaces the master VEVENT
                      including RRULE → "this entire series". The
                      copy is amber/warning-tinted because the
                      blast radius is bigger than the user might
                      expect from a single-event UI affordance. */}
              {(event.recurringEventId || event.recurrenceRule) &&
                (calendarProvider === "icloud" ? (
                  <div className="flex items-start gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2">
                    <Repeat
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400"
                      aria-hidden
                    />
                    <div className="text-xs">
                      <p className="font-medium text-amber-700 dark:text-amber-300">
                        Sự kiện lặp lại · toàn bộ chuỗi
                      </p>
                      <p className="mt-0.5 text-amber-700/80 dark:text-amber-300/80">
                        iCloud không hỗ trợ sửa từng lần —
                        mọi thay đổi ở đây áp dụng cho tất cả các lần.
                        Để sửa một lần, hãy dùng ứng dụng Lịch iCloud.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start gap-2 rounded-md border border-dashed border-border/60 bg-muted/30 px-3 py-2">
                    <Repeat
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground"
                      aria-hidden
                    />
                    <div className="text-xs">
                      <p className="font-medium text-foreground/80">
                        Sự kiện lặp lại · lần này
                      </p>
                      <p className="mt-0.5 text-muted-foreground">
                        Thay đổi ở đây chỉ áp dụng cho lần này. Để
                        sửa cả chuỗi, hãy dùng ứng dụng lịch gốc.
                      </p>
                    </div>
                  </div>
                ))}
              {isEditing && editState ? (
                <EditForm
                  state={editState}
                  setState={setEditState}
                  disabled={isMutating}
                />
              ) : (
                <ViewBody
                  event={event}
                  rsvpStatus={rsvpStatus ?? null}
                  canRsvp={
                    !calendarReadOnly &&
                    calendarProvider !== "icloud" &&
                    canAnswerInvitation(event)
                  }
                  onRsvp={handleRsvp}
                  rsvpPending={rsvpMutation.isPending}
                />
              )}

              <div className="border-t pt-5 space-y-2">
                {isEditing ? (
                  <>
                    <Button
                      onClick={handleSave}
                      disabled={isMutating}
                      className="w-full justify-center"
                      variant="default"
                    >
                      {updateMutation.isPending && (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      )}
                      Lưu thay đổi
                    </Button>
                    <Button
                      onClick={handleCancelEdit}
                      disabled={isMutating}
                      className="w-full justify-center"
                      variant="outline"
                    >
                      Hủy
                    </Button>
                  </>
                ) : (
                  <>
                    {canEdit && (
                      <Button
                        onClick={handleStartEdit}
                        className="w-full justify-start"
                        variant={meetingUrlFor(event) ? "outline" : "default"}
                      >
                        <Pencil className="mr-2 h-4 w-4" />
                        Sửa sự kiện
                      </Button>
                    )}
                    <Button
                      onClick={handleCreateTask}
                      disabled={!onCreateTask}
                      className="w-full justify-start"
                      variant={canEdit ? "outline" : "default"}
                    >
                      <Plus className="mr-2 h-4 w-4" />
                      Tạo công việc từ sự kiện
                    </Button>
                    {/* Intentionally no "Mở trong ứng dụng lịch" link — the
                        in-app sheet supports full edit/delete and is
                        the canonical surface. Bouncing out to Google /
                        Outlook would split the user's mental model. */}
                    {canEdit && (
                      <Button
                        onClick={() => setConfirmDeleteOpen(true)}
                        className="w-full justify-start text-destructive hover:bg-destructive/10 hover:text-destructive"
                        variant="ghost"
                      >
                        <Trash2 className="mr-2 h-4 w-4" />
                        Xóa sự kiện
                      </Button>
                    )}
                  </>
                )}
              </div>

              {!canEdit && !isEditing && (
                <p className="pt-2 text-[11px] text-muted-foreground/70">
                  Lịch này chỉ đọc — không thể sửa hay xóa sự kiện ở đây.
                </p>
              )}
            </div>
          )}
        </SheetContent>
      </Sheet>

      <Dialog open={confirmDeleteOpen} onOpenChange={setConfirmDeleteOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Xóa sự kiện này?</DialogTitle>
            <DialogDescription>
              Sự kiện cũng sẽ bị xóa khỏi ứng dụng lịch gốc. Không thể hoàn tác.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-2">
            <Button
              variant="outline"
              onClick={() => setConfirmDeleteOpen(false)}
              disabled={deleteMutation.isPending}
            >
              Hủy
            </Button>
            <Button
              variant="destructive"
              onClick={handleDelete}
              disabled={deleteMutation.isPending}
            >
              {deleteMutation.isPending && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              Xóa
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Meeting links people paste into the location or description. */
const MEETING_URL =
  /https:\/\/(?:meet\.google\.com|[\w.-]*zoom\.us|teams\.microsoft\.com|teams\.live\.com)\/[^\s"'<>]+/i;

function meetingUrlFor(event: CalendarEvent): string | null {
  if (event.conferenceUrl && /^https?:\/\//i.test(event.conferenceUrl)) return event.conferenceUrl;
  const text = `${event.location ?? ""} ${event.description ?? ""}`;
  return text.match(MEETING_URL)?.[0] ?? null;
}

/** Invitees can answer; organizers of their own event can't. */
function canAnswerInvitation(event: CalendarEvent): boolean {
  if (!event.responseStatus) return false;
  const self = event.attendees?.find((a) => a.self);
  return !self?.organizer;
}

const RSVP_OPTIONS: Array<{ value: CalendarRsvpResponse; label: string }> = [
  { value: "accepted", label: "Có" },
  { value: "tentative", label: "Có thể" },
  { value: "declined", label: "Không" },
];

const ATTENDEE_STATUS_DOT: Record<string, string> = {
  accepted: "bg-emerald-500",
  declined: "bg-red-500",
  tentative: "bg-amber-500",
};

const ATTENDEES_SHOWN = 6;

function ViewBody({
  event,
  rsvpStatus,
  canRsvp,
  onRsvp,
  rsvpPending,
}: {
  event: CalendarEvent;
  rsvpStatus: CalendarEvent["responseStatus"];
  canRsvp: boolean;
  onRsvp: (response: CalendarRsvpResponse) => void;
  rsvpPending: boolean;
}) {
  const meetingUrl = meetingUrlFor(event);
  return (
    <>
      {meetingUrl && (
        <Button asChild className="w-full justify-center">
          <a href={meetingUrl} target="_blank" rel="noopener noreferrer">
            <Video className="mr-2 h-4 w-4" />
            Tham gia cuộc họp
          </a>
        </Button>
      )}
      {canRsvp && (
        <div className="flex items-center gap-3 text-sm">
          <span className="text-muted-foreground">Bạn tham gia?</span>
          <div
            role="radiogroup"
            aria-label="Câu trả lời của bạn"
            className="flex flex-1 gap-1 rounded-md bg-muted/60 p-0.5"
          >
            {RSVP_OPTIONS.map((option) => {
              const selected = rsvpStatus === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  disabled={rsvpPending}
                  onClick={() => !selected && onRsvp(option.value)}
                  className={cn(
                    "flex-1 rounded px-2 py-1 text-xs font-medium transition-colors",
                    selected
                      ? "bg-surface text-foreground shadow-card"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>
      )}
      <div className="flex items-start gap-3 text-sm">
        <Clock className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
        <div className="text-foreground/90">{formatEventTime(event)}</div>
      </div>
      {event.location && (
        <div className="flex items-start gap-3 text-sm">
          <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
          <div className="text-foreground/90 wrap-break-word">
            {event.location}
          </div>
        </div>
      )}
      {event.description && (
        <div className="flex items-start gap-3 text-sm">
          <AlignLeft className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
          {/* Provider descriptions are rich HTML for Google/Outlook
              and plain text for iCloud/manual; `descriptionToHtml`
              normalises both shapes, then `HtmlContent` sanitises
              with DOMPurify before rendering. */}
          <HtmlContent
            html={descriptionToHtml(event.description)}
            className="text-foreground/90 wrap-break-word"
          />
        </div>
      )}
      {event.attendees && event.attendees.length > 0 && (
        <AttendeeList attendees={event.attendees} />
      )}
    </>
  );
}

function AttendeeList({ attendees }: { attendees: CalendarEventAttendee[] }) {
  const [expanded, setExpanded] = React.useState(false);
  const going = attendees.filter((a) => a.responseStatus === "accepted").length;
  const shown = expanded ? attendees : attendees.slice(0, ATTENDEES_SHOWN);
  return (
    <div className="flex items-start gap-3 text-sm">
      <Users className="mt-0.5 h-4 w-4 flex-shrink-0 text-muted-foreground" />
      <div className="min-w-0 flex-1 space-y-2">
        <p className="text-foreground/90">
          {attendees.length} guests
          <span className="text-muted-foreground"> · {going} going</span>
        </p>
        <ul className="space-y-1.5">
          {shown.map((a) => (
            <li key={a.email} className="flex items-center gap-2">
              <span className="relative flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-muted text-[10px] font-medium uppercase text-muted-foreground">
                {(a.name || a.email).slice(0, 2)}
                <span
                  className={cn(
                    "absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full ring-2 ring-background",
                    ATTENDEE_STATUS_DOT[a.responseStatus ?? ""] ??
                      "bg-muted-foreground/40"
                  )}
                  aria-hidden
                />
              </span>
              <span className="min-w-0 truncate text-foreground/90">
                {a.name || a.email}
                {a.self && (
                  <span className="text-muted-foreground"> (you)</span>
                )}
              </span>
              {a.organizer && (
                <span className="flex-shrink-0 text-[11px] text-muted-foreground">
                  Người tổ chức
                </span>
              )}
            </li>
          ))}
        </ul>
        {attendees.length > ATTENDEES_SHOWN && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="text-xs text-muted-foreground hover:text-foreground"
          >
            {expanded
              ? "Thu gọn"
              : `Hiện tất cả ${attendees.length} khách`}
          </button>
        )}
      </div>
    </div>
  );
}

function EditForm({
  state,
  setState,
  disabled,
}: {
  state: EditableState;
  setState: (next: EditableState) => void;
  disabled: boolean;
}) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <Label htmlFor="event-allday" className="text-sm font-medium">
          Cả ngày
        </Label>
        <Switch
          id="event-allday"
          checked={state.isAllDay}
          disabled={disabled}
          onCheckedChange={(next) => {
            // Switching to/from all-day reformats the start/end inputs to
            // the right type. Crucially, do NOT round-trip through
            // UTC — toISOString.slice(0,10) shifts the date by one for
            // users far enough from UTC. Pull the YYYY-MM-DD prefix
            // straight from the local datetime-local string when going
            // timed → all-day, and re-anchor at 09:00 local when going
            // all-day → timed (sensible default for "what time?").
            if (next === state.isAllDay) return;
            const datePart = (s: string) => s.slice(0, 10);
            const newStart = next
              ? state.start
                ? datePart(state.start)
                : toAllDayInputValue(localMidnightTodayUtc())
              : state.start
                ? `${state.start}T09:00`
                : toLocalInputValue(new Date());
            const newEnd = next
              ? state.end
                ? datePart(state.end)
                : toAllDayInputValue(localMidnightTodayUtc())
              : state.end
                ? `${state.end}T10:00`
                : toLocalInputValue(new Date());
            setState({
              ...state,
              isAllDay: next,
              start: newStart,
              end: newEnd,
            });
          }}
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="event-start" className="text-xs text-muted-foreground">
            Bắt đầu
          </Label>
          <Input
            id="event-start"
            type={state.isAllDay ? "date" : "datetime-local"}
            value={state.start}
            disabled={disabled}
            onChange={(e) => setState({ ...state, start: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="event-end" className="text-xs text-muted-foreground">
            Kết thúc
          </Label>
          <Input
            id="event-end"
            type={state.isAllDay ? "date" : "datetime-local"}
            value={state.end}
            disabled={disabled}
            onChange={(e) => setState({ ...state, end: e.target.value })}
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="event-location" className="text-xs text-muted-foreground">
          Địa điểm
        </Label>
        <Input
          id="event-location"
          value={state.location}
          disabled={disabled}
          placeholder="Thêm địa điểm"
          onChange={(e) => setState({ ...state, location: e.target.value })}
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="event-description" className="text-xs text-muted-foreground">
          Mô tả
        </Label>
        <Textarea
          id="event-description"
          value={state.description}
          disabled={disabled}
          placeholder="Thêm ghi chú"
          rows={4}
          onChange={(e) => setState({ ...state, description: e.target.value })}
        />
      </div>
    </div>
  );
}
