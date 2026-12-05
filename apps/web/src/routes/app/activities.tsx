import * as React from "react";
import {
  CalendarPlus,
  Flame,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  Search,
} from "lucide-react";
import type { LibraryActivity, TaskPriority } from "@open-sunsama/types";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Switch,
} from "@/components/ui";
import {
  ActivityIcon,
  ActivityIconPicker,
} from "@/components/activities/activity-icons";
import { Sticker } from "@/components/stickers";
import {
  activitySearchText,
  formatActivityMinutes,
} from "@/components/activities/activity-picker";
import {
  ACTIVITY_COLORS,
  DEFAULT_ACTIVITY_MINS,
  MAX_ACTIVITIES,
  useActivityLibrary,
  type ActivityInput,
} from "@/hooks/useActivityLibrary";
import { parseDuration } from "@/lib/parse-duration";
import { cn } from "@/lib/utils";

// The day picker dialog is only needed once a card's button is clicked.
const ActivityScheduleDialog = React.lazy(() =>
  import("@/components/activities/activity-schedule-dialog").then((m) => ({
    default: m.ActivityScheduleDialog,
  }))
);

const PRIORITIES: { id: TaskPriority; label: string; dot: string }[] = [
  { id: "P0", label: "Khẩn cấp", dot: "bg-red-400" },
  { id: "P1", label: "Cao", dot: "bg-amber-400" },
  { id: "P2", label: "Bình thường", dot: "bg-indigo-400" },
  { id: "P3", label: "Thấp", dot: "bg-slate-400" },
];

interface FormState {
  title: string;
  duration: string;
  color: string;
  icon: string;
  priority: TaskPriority;
  notes: string;
  streakEnabled: boolean;
}

const EMPTY_FORM: FormState = {
  title: "",
  duration: "",
  color: ACTIVITY_COLORS[0]!,
  icon: "BookOpen",
  priority: "P2",
  notes: "",
  streakEnabled: false,
};

function toForm(a: LibraryActivity): FormState {
  return {
    title: a.title,
    duration: a.estimatedMins ? formatActivityMinutes(a.estimatedMins) : "",
    color: a.color ?? ACTIVITY_COLORS[0]!,
    icon: a.icon ?? "Sparkles",
    priority: a.priority ?? "P2",
    notes: a.notes ?? "",
    streakEnabled: a.streakEnabled === true,
  };
}

/** Validates the form; returns the activity input or an error message. */
function fromForm(f: FormState): { value?: ActivityInput; error?: string } {
  const title = f.title.trim();
  if (!title) return { error: "Hãy nhập tên hoạt động." };
  let estimatedMins: number | undefined;
  if (f.duration.trim()) {
    const mins = parseDuration(f.duration);
    if (mins === null || mins < 5) {
      return {
        error:
          "Ước lượng không hợp lệ. Thử 45, 1h30 hoặc 1:30 (tối thiểu 5 phút).",
      };
    }
    estimatedMins = mins;
  }
  return {
    value: {
      title,
      ...(estimatedMins ? { estimatedMins } : {}),
      color: f.color,
      icon: f.icon,
      streakEnabled: f.streakEnabled,
      priority: f.priority,
      ...(f.notes.trim() ? { notes: f.notes.trim() } : {}),
    },
  };
}

function ActivityFields({
  form,
  onChange,
  autoFocus,
}: {
  form: FormState;
  onChange: (f: FormState) => void;
  autoFocus?: boolean;
}) {
  const preview = form.duration.trim() ? parseDuration(form.duration) : null;
  const input =
    "h-9 w-full rounded-lg border border-border bg-background/60 px-3 text-[13px] outline-none placeholder:text-muted-foreground/70 focus:border-primary";
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_140px]">
        <label className="space-y-1">
          <span className="text-[12px] text-muted-foreground">
            Tên hoạt động
          </span>
          <input
            autoFocus={autoFocus}
            value={form.title}
            maxLength={200}
            onChange={(e) => onChange({ ...form, title: e.target.value })}
            placeholder="vd: Chạy bộ, Học tiếng Anh"
            className={input}
          />
        </label>
        <label className="space-y-1">
          <span className="text-[12px] text-muted-foreground">Ước lượng</span>
          <input
            value={form.duration}
            onChange={(e) => onChange({ ...form, duration: e.target.value })}
            placeholder="vd: 1h30"
            className={input}
          />
          {preview !== null && (
            <span className="block text-[11px] text-muted-foreground">
              = {formatActivityMinutes(preview)}
            </span>
          )}
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div className="space-y-1">
          <span className="block text-[12px] text-muted-foreground">Màu</span>
          <div className="flex gap-1.5">
            {ACTIVITY_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Màu ${c}`}
                aria-pressed={form.color === c}
                onClick={() => onChange({ ...form, color: c })}
                className={cn(
                  "h-6 w-6 rounded-full border-2 transition-transform hover:scale-110",
                  form.color === c ? "border-foreground" : "border-transparent"
                )}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
        </div>
        <div className="space-y-1">
          <span className="block text-[12px] text-muted-foreground">
            Ưu tiên
          </span>
          <div className="flex gap-1">
            {PRIORITIES.map((p) => (
              <button
                key={p.id}
                type="button"
                aria-pressed={form.priority === p.id}
                onClick={() => onChange({ ...form, priority: p.id })}
                title={p.label}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[12px] transition-colors",
                  form.priority === p.id
                    ? "border-primary bg-primary/15 text-foreground"
                    : "border-border text-muted-foreground hover:text-foreground"
                )}
              >
                <span className={cn("h-2 w-2 rounded-full", p.dot)} />
                {p.id}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="space-y-1">
        <span className="block text-[12px] text-muted-foreground">
          Biểu tượng
        </span>
        <ActivityIconPicker
          value={form.icon}
          color={form.color}
          onChange={(icon) => onChange({ ...form, icon })}
        />
      </div>

      <label className="flex items-center justify-between gap-4 rounded-xl bg-pastel-peach/30 p-3">
        <span>
          <span className="flex items-center gap-2 text-sm font-medium">
            <Flame className="h-4 w-4 text-pastel-peach-fg" />
            Giữ chuỗi riêng cho hoạt động này
          </span>
          <span className="mt-1 block text-xs text-muted-foreground">
            Lên lịch và hoàn thành một việc để nối chuỗi riêng. Muốn gộp
            Reading, Listening hoặc các bài gym, tạo nhóm ở trang Giữ chuỗi.
          </span>
        </span>
        <Switch
          checked={form.streakEnabled}
          onCheckedChange={(streakEnabled) =>
            onChange({ ...form, streakEnabled })
          }
          aria-label="Giữ chuỗi cho hoạt động này"
        />
      </label>

      <label className="block space-y-1">
        <span className="text-[12px] text-muted-foreground">
          Ghi chú (không bắt buộc)
        </span>
        <textarea
          value={form.notes}
          maxLength={2000}
          rows={2}
          onChange={(e) => onChange({ ...form, notes: e.target.value })}
          className="w-full resize-y rounded-lg border border-border bg-background/60 px-3 py-2 text-[13px] outline-none focus:border-primary"
        />
      </label>
    </div>
  );
}

function ActivityCard({
  activity,
  onSchedule,
  onEdit,
  onDelete,
  onToggleStreak,
  saving,
}: {
  activity: LibraryActivity;
  onSchedule: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onToggleStreak: (enabled: boolean) => void;
  saving: boolean;
}) {
  const color = activity.color ?? ACTIVITY_COLORS[0]!;
  const priority = PRIORITIES.find((p) => p.id === (activity.priority ?? "P2"));
  return (
    <div
      className="flex flex-col rounded-xl border border-border/60 bg-card p-4"
      style={{ borderLeft: `4px solid ${color}` }}
    >
      <div className="flex items-start gap-3">
        <ActivityIcon name={activity.icon} color={color} size="lg" />
        <div className="min-w-0 flex-1">
          <h3
            className="truncate text-[15px] font-semibold"
            title={activity.title}
          >
            {activity.title}
          </h3>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-[12px] text-muted-foreground">
            <span className="rounded bg-muted px-1.5 py-0.5 tabular-nums">
              {formatActivityMinutes(
                activity.estimatedMins ?? DEFAULT_ACTIVITY_MINS
              )}
              {!activity.estimatedMins && " (mặc định)"}
            </span>
            {priority && (
              <span className="inline-flex items-center gap-1">
                <span className={cn("h-2 w-2 rounded-full", priority.dot)} />
                {priority.id} · {priority.label}
              </span>
            )}
          </div>
        </div>
        <button
          type="button"
          aria-label={`Sửa ${activity.title}`}
          onClick={onEdit}
          className="rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground"
        >
          <Pencil className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          aria-label={`Xóa ${activity.title}`}
          onClick={onDelete}
          className="rounded-md p-1.5 text-muted-foreground hover:bg-destructive/15 hover:text-destructive"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
      {activity.notes && (
        <p className="mt-2 line-clamp-2 text-[12px] text-muted-foreground">
          {activity.notes}
        </p>
      )}
      <label className="mt-3 flex items-center justify-between gap-3 rounded-lg bg-muted/50 px-3 py-2 text-sm">
        <span className="inline-flex items-center gap-1.5">
          <Flame className="h-4 w-4 text-pastel-peach-fg" />
          Giữ chuỗi
        </span>
        <Switch
          checked={activity.streakEnabled === true}
          disabled={saving}
          onCheckedChange={onToggleStreak}
          aria-label={`Giữ chuỗi cho ${activity.title}`}
        />
      </label>
      <Button className="mt-3 self-start" size="sm" onClick={onSchedule}>
        <CalendarPlus className="h-4 w-4" />
        Thêm vào ngày
      </Button>
    </div>
  );
}

export default function ActivitiesPage() {
  const { list, add, update, remove, isSaving } = useActivityLibrary();
  const [creating, setCreating] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const visible = list.filter((a) =>
    activitySearchText(a.title).includes(activitySearchText(query))
  );
  const [form, setForm] = React.useState<FormState>(EMPTY_FORM);
  const [error, setError] = React.useState<string | null>(null);
  const [scheduling, setScheduling] = React.useState<LibraryActivity | null>(
    null
  );
  const [editing, setEditing] = React.useState<LibraryActivity | null>(null);
  const [editForm, setEditForm] = React.useState<FormState>(EMPTY_FORM);
  const [editError, setEditError] = React.useState<string | null>(null);
  const [deleting, setDeleting] = React.useState<LibraryActivity | null>(null);

  const submit = async () => {
    const { value, error: err } = fromForm(form);
    if (!value) {
      setError(err ?? null);
      return;
    }
    setError(null);
    try {
      const created = await add(value);
      if (created) {
        setForm({ ...EMPTY_FORM, color: form.color });
        setCreating(false);
        setQuery("");
      }
    } catch {
      // toast already shown
    }
  };

  const saveEdit = async () => {
    if (!editing) return;
    const { value, error: err } = fromForm(editForm);
    if (!value) {
      setEditError(err ?? null);
      return;
    }
    try {
      // Clear optional fields the user emptied.
      await update(editing.id, {
        estimatedMins: undefined,
        notes: undefined,
        ...value,
      });
      setEditing(null);
    } catch {
      // toast already shown
    }
  };

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto w-full max-w-[1280px] px-4 py-5 sm:px-6">
        <h1 className="flex items-center gap-2 text-[28px] font-bold tracking-tight">
          Thư viện việc
          <Sticker name="pencil" size={34} tilt={8} />
        </h1>
        <p className="mt-0.5 text-[13px] text-muted-foreground">
          Lưu các việc bạn hay làm ở đây. Mỗi lần thêm vào ngày sẽ tạo một bản
          riêng; việc gốc luôn ở trong thư viện để dùng tiếp.
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <label className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-border bg-card px-3">
            <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
            <input
              aria-label="Tìm mẫu việc"
              placeholder="Tìm trong thư viện…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="h-10 min-w-0 flex-1 bg-transparent text-sm outline-none"
            />
          </label>
          <Button
            onClick={() => setCreating(true)}
            disabled={list.length >= MAX_ACTIVITIES}
          >
            <Plus className="h-4 w-4" /> Thêm hoạt động
          </Button>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          {list.length} mẫu việc · Bấm “Thêm vào ngày” để đưa mẫu vào kế hoạch;
          mẫu gốc vẫn được giữ ở đây.
        </p>

        <h2 className="mt-5 text-[15px] font-semibold">Mẫu việc của bạn</h2>
        {list.length > 0 && visible.length === 0 && (
          <p className="mt-4 text-sm text-muted-foreground">
            Không có mẫu việc khớp từ khóa.
          </p>
        )}
        {list.length === 0 ? (
          <div className="mt-3 flex flex-col items-center gap-2 rounded-xl border border-dashed border-border/60 px-5 py-10 text-center text-[13px] text-muted-foreground">
            <Sticker name="notebook" size={56} tilt={-6} />
            Chưa có hoạt động nào. Bấm “Thêm hoạt động” để tạo mẫu đầu tiên nhé!
          </div>
        ) : (
          <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {visible.map((a) => (
              <ActivityCard
                key={a.id}
                activity={a}
                onSchedule={() => setScheduling(a)}
                saving={isSaving}
                onToggleStreak={(streakEnabled) => {
                  void update(a.id, { streakEnabled }).catch(() => undefined);
                }}
                onEdit={() => {
                  setEditing(a);
                  setEditForm(toForm(a));
                  setEditError(null);
                }}
                onDelete={() => setDeleting(a)}
              />
            ))}
          </div>
        )}
      </div>

      <Dialog
        open={creating}
        onOpenChange={(open) => {
          if (!isSaving) setCreating(open);
        }}
      >
        <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Thêm hoạt động</DialogTitle>
            <DialogDescription>
              Lưu một mẫu để dùng lại trong nhiều ngày.
            </DialogDescription>
          </DialogHeader>
          <form
            className="mt-2"
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            <ActivityFields form={form} onChange={setForm} />
            {error && (
              <p className="mt-2 text-[12px] text-destructive">{error}</p>
            )}
            <div className="mt-3 flex items-center gap-3">
              <Button type="submit" disabled={isSaving || !form.title.trim()}>
                {isSaving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="h-4 w-4" />
                )}
                Thêm vào thư viện
              </Button>
              <span className="text-[12px] text-muted-foreground">
                {list.length}/{MAX_ACTIVITIES} hoạt động
              </span>
            </div>
          </form>
        </DialogContent>
      </Dialog>
      {scheduling !== null && (
        <React.Suspense fallback={null}>
          <ActivityScheduleDialog
            activity={scheduling}
            open
            onOpenChange={(open) => {
              if (!open) setScheduling(null);
            }}
          />
        </React.Suspense>
      )}

      <Dialog
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Sửa hoạt động</DialogTitle>
            <DialogDescription>
              Thay đổi chỉ áp dụng cho các lần thêm sau; công việc đã tạo giữ
              nguyên.
            </DialogDescription>
          </DialogHeader>
          <ActivityFields form={editForm} onChange={setEditForm} autoFocus />
          {editError && (
            <p className="text-[12px] text-destructive">{editError}</p>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>
              Hủy
            </Button>
            <Button onClick={() => void saveEdit()} disabled={isSaving}>
              {isSaving && <Loader2 className="h-4 w-4 animate-spin" />}
              Lưu thay đổi
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
      >
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Xóa hoạt động?</DialogTitle>
            <DialogDescription>
              “{deleting?.title}” sẽ bị xóa khỏi thư viện. Các công việc đã tạo
              từ hoạt động này vẫn được giữ.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleting(null)}>
              Hủy
            </Button>
            <Button
              variant="destructive"
              disabled={isSaving}
              onClick={() => {
                if (!deleting) return;
                void remove(deleting.id)
                  .then(() => setDeleting(null))
                  .catch(() => undefined);
              }}
            >
              Xóa
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
