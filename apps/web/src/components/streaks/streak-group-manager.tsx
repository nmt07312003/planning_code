import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Plus, Pencil, Trash2, Layers3 } from "lucide-react";
import type { LibraryActivity, StreakGroup } from "@open-sunsama/types";
import { useAuth } from "@/hooks/useAuth";
import { useStreakGroups } from "@/hooks/useStreakGroups";
import {
  ActivityIcon,
  ActivityIconPicker,
} from "@/components/activities/activity-icons";
import { activitySearchText } from "@/components/activities/activity-picker";
import {
  Button,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  Switch,
} from "@/components/ui";
import { ALL_STREAK_DAYS } from "@/lib/grouped-streak";
import { toast } from "@/hooks/use-toast";

const DAYS = [
  { day: 1, label: "Mon" },
  { day: 2, label: "Tue" },
  { day: 3, label: "Wed" },
  { day: 4, label: "Thu" },
  { day: 5, label: "Fri" },
  { day: 6, label: "Sat" },
  { day: 0, label: "Sun" },
];

export function StreakGroupManager() {
  const { user } = useAuth();
  const { groups, saving, save, remove, toggle } = useStreakGroups();
  const activities = user?.preferences?.activityLibrary ?? [];
  const [editor, setEditor] = useState<StreakGroup | "new" | null>(null);
  const [deleting, setDeleting] = useState<StreakGroup | null>(null);
  return (
    <section
      id="nhom-chuoi"
      aria-label="Manage streak groups"
      className="mt-5 rounded-2xl border border-border/60 bg-card p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <Layers3 className="h-4 w-4 text-primary" />
            Streak groups
          </h2>
          <p className="mt-1 max-w-xl text-xs leading-5 text-muted-foreground">
            Reading today and listening tomorrow can both count towards your English streak. Different exercises can also count towards one gym streak.
          </p>
        </div>
        <Button
          size="sm"
          onClick={() => setEditor("new")}
          disabled={saving || groups.length >= 50}
        >
          <Plus className="mr-1.5 h-4 w-4" />
          Create streak group
        </Button>
      </div>
      {groups.length > 0 && (
        <div className="mt-4 space-y-2">
          {groups.map((group) => (
            <div
              key={group.id}
              className="flex items-center gap-3 rounded-xl border border-border/60 p-3"
            >
              <ActivityIcon
                name={group.icon ?? "BookOpen"}
                color={group.color ?? "#8B5CF6"}
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{group.title}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {group.activityIds.length} {group.activityIds.length === 1 ? "activity" : "activities"} · At least {group.dailyTarget}{" "}
                  {group.dailyTarget === 1 ? "task" : "tasks"} per day{group.enabled === false && " · Paused"}
                </p>
              </div>
              <Switch
                checked={group.enabled !== false}
                disabled={saving}
                aria-label={`Track group ${group.title}`}
                onCheckedChange={(enabled) => {
                  void toggle(group.id, enabled).catch(() => {});
                }}
              />
              <button
                type="button"
                aria-label={`Edit group ${group.title}`}
                title="Edit group"
                disabled={saving}
                onClick={() => setEditor(group)}
                className="rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-primary"
              >
                <Pencil className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label={`Delete group ${group.title}`}
                title="Delete group"
                disabled={saving}
                onClick={() => setDeleting(group)}
                className="rounded-lg p-2 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}
      {!groups.length && (
        <p className="mt-3 rounded-xl bg-primary/5 p-3 text-xs leading-5 text-muted-foreground">
          Name your streak and select the activities that count. By default, completing any one of them each day is enough.
        </p>
      )}
      {editor && (
        <GroupEditor
          key={typeof editor === "string" ? "new" : editor.id}
          initial={editor === "new" ? undefined : editor}
          activities={activities}
          saving={saving}
          onClose={() => setEditor(null)}
          onSave={async (group) => {
            await save(group);
            setEditor(null);
            toast({
              title: "Streak group saved",
              description: `Selected activities now count towards “${group.title}”.`,
            });
          }}
        />
      )}
      <Dialog
        open={!!deleting}
        onOpenChange={(open) => {
          if (!open && !saving) setDeleting(null);
        }}
      >
        <DialogContent className="sm:rounded-2xl">
          <DialogHeader>
            <DialogTitle>Delete group “{deleting?.title}”?</DialogTitle>
            <DialogDescription>
              Your tasks and library will be kept. Recreate the group to recalculate the streak from saved tasks.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              disabled={saving}
              onClick={() => setDeleting(null)}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={saving}
              onClick={() => {
                if (deleting)
                  void remove(deleting.id)
                    .then(() => setDeleting(null))
                    .catch(() => {});
              }}
            >
              Delete group
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}

function GroupEditor({
  initial,
  activities,
  saving,
  onClose,
  onSave,
}: {
  initial?: StreakGroup;
  activities: LibraryActivity[];
  saving: boolean;
  onClose: () => void;
  onSave: (group: StreakGroup) => Promise<void>;
}) {
  const [title, setTitle] = useState(initial?.title ?? "");
  const [ids, setIds] = useState(initial?.activityIds ?? []);
  const [dailyTarget, setDailyTarget] = useState(initial?.dailyTarget ?? 1);
  const [weekdays, setWeekdays] = useState(
    initial?.weekdays ?? [...ALL_STREAK_DAYS]
  );
  const [icon, setIcon] = useState(initial?.icon ?? "BookOpen");
  const [color, setColor] = useState(initial?.color ?? "#8B5CF6");
  const [query, setQuery] = useState("");
  const filtered = activities.filter((activity) =>
    activitySearchText(activity.title).includes(
      activitySearchText(query.trim())
    )
  );
  const missingIds = ids.filter(
    (id) => !activities.some((activity) => activity.id === id)
  );
  const valid =
    title.trim().length > 0 &&
    ids.length > 0 &&
    weekdays.length > 0 &&
    Number.isInteger(dailyTarget) &&
    dailyTarget >= 1 &&
    dailyTarget <= 20;
  const toggleId = (id: string) =>
    setIds((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id]
    );
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !saving) onClose();
      }}
    >
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl sm:rounded-2xl">
        <DialogHeader>
          <DialogTitle>
            {initial ? "Edit streak group" : "Create streak group"} 🌱
          </DialogTitle>
          <DialogDescription>
            Track several activities as one habit.
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={async (event) => {
            event.preventDefault();
            if (!valid || saving) return;
            try {
              await onSave({
                id:
                  initial?.id ??
                  globalThis.crypto?.randomUUID?.() ??
                  `group-${Date.now()}`,
                title: title.trim(),
                activityIds: ids,
                dailyTarget,
                weekdays,
                enabled: initial?.enabled ?? true,
                icon,
                color,
              });
            } catch {
              /* The save hook shows the error and leaves the editor open. */
            }
          }}
        >
          <fieldset disabled={saving} className="space-y-4">
            <label className="block space-y-1.5 text-xs font-medium">
              Streak name
              <input
                required
                maxLength={100}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="e.g. English practice, Gym…"
                className="h-10 w-full rounded-lg border bg-background px-3 text-sm"
              />
            </label>
            {!initial && (
              <div className="flex flex-wrap gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setTitle("English practice");
                    setIcon("BookOpen");
                    setColor("#8B5CF6");
                  }}
                  className="rounded-full bg-pastel-violet px-3 py-1.5 text-pastel-violet-fg"
                >
                  📚 English practice
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTitle("Gym");
                    setIcon("Dumbbell");
                    setColor("#14B8A6");
                  }}
                  className="rounded-full bg-pastel-mint px-3 py-1.5 text-pastel-mint-fg"
                >
                  💪 Gym
                </button>
              </div>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xs font-medium">Icon</span>
              <ActivityIconPicker
                value={icon}
                color={color}
                onChange={setIcon}
              />
              <label className="flex items-center gap-2 text-xs">
                Group colour
                <input
                  type="color"
                  aria-label="Group colour"
                  value={color}
                  onChange={(event) => setColor(event.target.value)}
                  className="h-8 w-10 rounded border bg-background"
                />
              </label>
            </div>
            <div className="space-y-2">
              <p className="text-xs font-medium">
                Activities in this group · Selected {ids.length}
              </p>
              <input
                aria-label="Find activities to add"
                placeholder="Search the task library…"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                className="h-9 w-full rounded-lg border bg-background px-3 text-xs"
              />
              <div className="max-h-48 space-y-1 overflow-y-auto rounded-xl border p-2">
                {filtered.map((activity) => (
                  <label
                    key={activity.id}
                    className="flex cursor-pointer items-center gap-3 rounded-lg p-2 hover:bg-primary/5"
                  >
                    <input
                      type="checkbox"
                      checked={ids.includes(activity.id)}
                      onChange={() => toggleId(activity.id)}
                      className="h-4 w-4 accent-[var(--primary)]"
                    />
                    <ActivityIcon name={activity.icon} color={activity.color} />
                    <span className="min-w-0 break-words text-sm">
                      {activity.title}
                    </span>
                  </label>
                ))}
                {!filtered.length && (
                  <p className="p-2 text-xs text-muted-foreground">
                    {activities.length
                      ? "No matching tasks."
                      : "Your library is empty. "}
                    {!activities.length && (
                      <Link
                        to="/app/activities"
                        onClick={onClose}
                        className="text-primary underline"
                      >
                        Add a task first
                      </Link>
                    )}
                  </p>
                )}
                {missingIds.map((id, index) => (
                  <label
                    key={id}
                    className="flex items-center gap-3 p-2 text-xs text-muted-foreground"
                  >
                    <input
                      type="checkbox"
                      checked
                      onChange={() => toggleId(id)}
                    />
                    Activities no longer in the library ({index + 1}) · History retained
                  </label>
                ))}
              </div>
              <p className="text-[11px] leading-4 text-muted-foreground">
                Individual tracking is optional. Reading and listening can both extend the same streak.
              </p>
            </div>
            <label className="flex items-center justify-between gap-4 rounded-xl bg-primary/5 p-3">
              <span className="text-xs font-medium">
                How many tasks must you complete each day?
                <span className="mt-1 block font-normal text-muted-foreground">
                  The default is one task. Reaching the target adds one day to your streak.
                </span>
              </span>
              <input
                type="number"
                aria-label="Minimum tasks per day"
                min={1}
                max={20}
                step={1}
                required
                value={dailyTarget}
                onChange={(event) => setDailyTarget(Number(event.target.value))}
                className="h-9 w-16 shrink-0 rounded-lg border bg-background px-2 text-center text-sm"
              />
            </label>
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="mr-auto text-xs font-medium">
                  Streak days
                </span>
                <button
                  type="button"
                  onClick={() => setWeekdays([...ALL_STREAK_DAYS])}
                  className="text-xs text-primary hover:underline"
                >
                  Every day
                </button>
                <button
                  type="button"
                  onClick={() => setWeekdays([1, 2, 3, 4, 5])}
                  className="text-xs text-primary hover:underline"
                >
                  Mon–Fri
                </button>
              </div>
              <div className="grid grid-cols-7 gap-1.5">
                {DAYS.map(({ day, label }) => (
                  <button
                    key={day}
                    type="button"
                    aria-label={`Track ${label}`}
                    aria-pressed={weekdays.includes(day)}
                    onClick={() =>
                      setWeekdays((current) =>
                        current.includes(day)
                          ? current.filter((item) => item !== day)
                          : [...current, day]
                      )
                    }
                    className={`min-h-9 rounded-lg border text-xs font-medium ${weekdays.includes(day) ? "border-primary/30 bg-primary/10 text-primary" : "text-muted-foreground"}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <p className="text-[11px] leading-4 text-muted-foreground">
                Rest days preserve your streak without adding a day. Select at least one day.
              </p>
            </div>
          </fieldset>
          <p className="text-[11px] leading-4 text-muted-foreground">
            Tasks count when completed on their scheduled day. Changes to activities, targets or days recalculate the streak history.
          </p>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={onClose}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={!valid || saving}>
              {saving ? "Saving…" : "Save group"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
