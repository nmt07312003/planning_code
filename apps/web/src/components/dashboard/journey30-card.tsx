import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Check, CalendarCheck, RotateCcw, Plus, Trash2 } from "lucide-react";
import type { Journey30Entry, User } from "@open-sunsama/types";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "@/hooks/use-toast";
import {
  Button,
  Input,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui";
import { Sticker } from "@/components/stickers";
import { DEFAULT_PREFERENCES } from "@/lib/themes";
import { calendarDay, shiftDay } from "@/lib/planning-streak";
import {
  journeyDays,
  toggleJourneyDay,
  getJourneys30,
  updateJourney30,
  editJourney30,
  journeyDuration,
  extendJourney30,
} from "@/lib/journey30";
import { cn } from "@/lib/utils";

export function Journey30Card() {
  const { user, updateUser } = useAuth();
  const client = useQueryClient();
  const zone =
    user?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone;
  const [today, setToday] = useState(() => calendarDay(new Date(), zone));
  const [title, setTitle] = useState("");
  const [creating, setCreating] = useState(false);
  const [createDate, setCreateDate] = useState(today);
  const [editing, setEditing] = useState<Journey30Entry | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDate, setEditDate] = useState("");
  const [saving, setSaving] = useState(false);
  const [extending, setExtending] = useState(false);
  const [extraDays, setExtraDays] = useState(30);
  const [page, setPage] = useState(0);
  const busy = useRef(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const journeys = getJourneys30(user?.preferences);
  const journey =
    journeys.find((item) => item.id === selectedId) ?? journeys[0];
  useEffect(() => {
    setPage(0);
  }, [journey?.id]);
  useEffect(() => {
    const refresh = () => setToday(calendarDay(new Date(), zone));
    refresh();
    const timer = window.setInterval(refresh, 30_000);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [zone]);

  async function save(
    transform: (current: Journey30Entry[]) => Journey30Entry[]
  ) {
    if (busy.current) return false;
    busy.current = true;
    setSaving(true);
    try {
      const latest = client.getQueryData<User>(["auth", "me"]) ?? user;
      const preferences = { ...DEFAULT_PREFERENCES, ...latest?.preferences };
      const next = transform(getJourneys30(preferences));
      if (next.length > 30)
        throw new Error(
          "You can have up to 30 journeys. Delete one before adding another."
        );
      const { journey30: _legacy, ...otherPreferences } = preferences;
      await updateUser({
        preferences: { ...otherPreferences, journeys30: next },
      });
      const saved = getJourneys30(
        client.getQueryData<User>(["auth", "me"])?.preferences
      );
      if (
        saved.length !== next.length ||
        next.some((item) => {
          const actual = saved.find((entry) => entry.id === item.id);
          return (
            !actual ||
            actual.title !== item.title ||
            actual.startDate !== item.startDate ||
            journeyDuration(actual) !== journeyDuration(item) ||
            [...actual.checkedDates].sort().join() !==
              [...item.checkedDates].sort().join()
          );
        })
      )
        throw new Error(
          "The server didn’t save all your journeys. Update the API and try again."
        );
      return true;
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Unable to save journey",
        description:
          error instanceof Error
            ? error.message
            : "Please try again. Your previous check-ins are safe.",
      });
      return false;
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }
  const days = journey ? journeyDays(journey, today) : [];
  const duration = journey ? journeyDuration(journey) : 30;
  const pages = Math.ceil(duration / 30);
  const visiblePage = Math.min(page, pages - 1);
  const count = days.filter((day) => day.checked).length;
  const prettyDate = (date: string) => date.split("-").reverse().join("/");
  const changeJourney = (
    transform: (current: Journey30Entry) => Journey30Entry
  ) =>
    journey
      ? save((items) => updateJourney30(items, journey.id, transform))
      : Promise.resolve(false);
  const start = async () => {
    const item: Journey30Entry = {
      id: crypto.randomUUID(),
      title: title.trim() || "My journey",
      startDate: createDate,
      checkedDates: [],
    };
    if (await save((items) => [...items, item])) {
      setSelectedId(item.id);
      setCreating(false);
      toast({
        title: "Journey created",
        description:
          "Your journey is below. Check in for day one when you’re ready.",
      });
    }
  };

  return (
    <section
      className="mt-6 min-w-0 rounded-2xl border border-border/60 bg-card bg-gradient-to-br from-pastel-violet/30 to-transparent p-5"
      aria-label="Daily journeys"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <CalendarCheck className="h-5 w-5 text-primary" />
            Daily journeys
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Check in manually each day. Journeys are tracked separately from tasks and streaks.
          </p>
        </div>
        <Sticker name="cap" size={42} tilt={8} />
      </div>
      <div
        className="mt-4 flex flex-wrap items-center gap-2"
        aria-label="Select journey"
      >
        {journeys.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={journey?.id === item.id}
            disabled={saving}
            className={cn(
              "max-w-full break-words rounded-lg border px-3 py-2 text-sm",
              journey?.id === item.id
                ? "border-primary bg-primary/10 text-primary"
                : "border-border hover:bg-accent"
            )}
            onClick={() => setSelectedId(item.id)}
          >
            {item.title}
          </button>
        ))}
        <Button
          size="sm"
          variant="outline"
          disabled={saving || journeys.length >= 30}
          onClick={() => {
            setTitle("");
            setCreateDate(today);
            setCreating(true);
          }}
        >
          <Plus className="mr-1.5 h-4 w-4" />
          Add journey
        </Button>
      </div>
      {journeys.length >= 30 && (
        <p className="mt-2 text-xs text-muted-foreground">
          You’ve reached the limit of 30 journeys. Delete one to add another.
        </p>
      )}
      {journey ? (
        <>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold break-words">{journey.title}</h3>
            <Button
              size="sm"
              variant="ghost"
              disabled={saving}
              onClick={() => {
                setEditing(journey);
                setEditTitle(journey.title);
                setEditDate(journey.startDate);
              }}
            >
              Edit journey
            </Button>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {prettyDate(journey.startDate)} –{" "}
            {prettyDate(shiftDay(journey.startDate, duration - 1))}
          </p>
          <div className="mt-3 flex flex-wrap items-baseline gap-2">
            <strong className="text-2xl text-primary">
              {count}/{duration} days
            </strong>
            <span className="text-xs text-muted-foreground">
              {count === duration
                ? "Goal reached! Extend this journey to keep going."
                : "Mỗi dấu check là một lần bạn dành thời gian cho mình."}
            </span>
          </div>
          <div
            className="mt-3 h-2 overflow-hidden rounded-full bg-muted"
            role="progressbar"
            aria-label="Journey progress"
            aria-valuemin={0}
            aria-valuemax={duration}
            aria-valuenow={count}
          >
            <div
              className="h-full rounded-full bg-primary transition-[width]"
              style={{ width: `${(count / duration) * 100}%` }}
            />
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={saving || duration >= 3650}
              onClick={() => {
                setExtraDays(30);
                setExtending(true);
              }}
            >
              <Plus className="mr-1.5 h-3.5 w-3.5" />
              Extend journey
            </Button>
            {pages > 1 && (
              <div className="flex items-center gap-2 text-xs">
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label="Previous 30 days"
                  disabled={visiblePage === 0}
                  onClick={() => setPage(visiblePage - 1)}
                >
                  ‹
                </Button>
                <span>
                  Day {visiblePage * 30 + 1}–
                  {Math.min(duration, (visiblePage + 1) * 30)} / {duration}
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label="Next 30 days"
                  disabled={visiblePage >= pages - 1}
                  onClick={() => setPage(visiblePage + 1)}
                >
                  ›
                </Button>
              </div>
            )}
          </div>
          <div className="mt-4 grid grid-cols-5 gap-2 sm:grid-cols-10">
            {days.slice(visiblePage * 30, (visiblePage + 1) * 30).map((day) => (
              <button
                key={day.date}
                type="button"
                disabled={day.future || saving}
                aria-pressed={day.checked}
                aria-label={`Day ${day.number}, ${prettyDate(day.date)}${day.today ? ", today" : ""}${day.checked ? ", checked in" : ""}`}
                title={`${prettyDate(day.date)} · ${day.future ? "Upcoming" : day.checked ? "Undo check-in" : "Check in"}`}
                onClick={() =>
                  void changeJourney((current) => ({
                    ...current,
                    ...toggleJourneyDay(
                      current,
                      day.date,
                      calendarDay(new Date(), zone)
                    ),
                  }))
                }
                className={cn(
                  "flex min-h-12 items-center justify-center gap-1 rounded-xl border text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary disabled:cursor-default",
                  day.checked
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border/60 bg-pastel-violet/50 hover:bg-pastel-violet",
                  day.future && "opacity-40",
                  day.today &&
                    "ring-2 ring-primary/40 ring-offset-2 ring-offset-card"
                )}
              >
                {day.checked && <Check className="h-3.5 w-3.5" />}
                {day.number}
              </button>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground" aria-live="polite">
              {saving
                ? "Saving…"
                : "Today is outlined. You can check in for a past day or select it again to undo. Future days are locked."}
            </p>
            <Button
              variant="ghost"
              size="sm"
              disabled={saving}
              aria-label={`Delete journey ${journey.title}`}
              className="text-destructive hover:bg-destructive/10 hover:text-destructive"
              onClick={async () => {
                if (
                  window.confirm(
                    `Delete “${journey.title}” and its check-ins? Your other journeys will be kept.`
                  )
                ) {
                  if (
                    await save((items) =>
                      items.filter((item) => item.id !== journey.id)
                    )
                  )
                    setSelectedId(null);
                }
              }}
            >
              <Trash2 className="mr-1.5 h-3.5 w-3.5" />
              Delete journey
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={saving}
              onClick={() => {
                if (
                  window.confirm(
                    "Restart today? This will clear all check-ins for the current journey."
                  )
                ) {
                  void changeJourney((current) => ({
                    ...current,
                    startDate: calendarDay(new Date(), zone),
                    checkedDates: [],
                  }));
                }
              }}
            >
              <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
              Restart
            </Button>
          </div>
        </>
      ) : (
        <div className="mt-5 rounded-xl border border-dashed border-primary/25 p-5 text-center text-sm text-muted-foreground">
          Select “Add journey” to name and start your first journey.
        </div>
      )}
      <Dialog
        open={extending && !!journey}
        onOpenChange={(open) => {
          if (!saving) setExtending(open);
        }}
      >
        <DialogContent className="sm:max-w-md sm:rounded-2xl">
          <DialogHeader>
            <DialogTitle>Extend “{journey?.title}”</DialogTitle>
            <DialogDescription>
              New days are added after the current end date. Your start date and check-ins stay the same.
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={async (event) => {
              event.preventDefault();
              if (!journey || saving) return;
              const oldDuration = duration;
              if (
                await changeJourney((current) =>
                  extendJourney30(current, extraDays)
                )
              ) {
                setExtending(false);
                setPage(Math.floor(oldDuration / 30));
                toast({
                  title: "Journey extended",
                  description: "All previous check-ins and history have been kept.",
                });
              }
            }}
          >
            <label className="block text-sm">
              Days to add
              <Input
                type="number"
                aria-label="Number of days to add"
                min={1}
                max={Math.min(365, 3650 - duration)}
                step={1}
                required
                disabled={saving}
                value={extraDays}
                onChange={(event) => setExtraDays(Number(event.target.value))}
                className="mt-2"
              />
            </label>
            <div className="flex gap-2">
              {[15, 30, 60].map((amount) => (
                <Button
                  key={amount}
                  type="button"
                  size="sm"
                  variant={extraDays === amount ? "default" : "outline"}
                  disabled={saving || duration + amount > 3650}
                  onClick={() => setExtraDays(amount)}
                >
                  +{amount} days
                </Button>
              ))}
            </div>
            {Number.isInteger(extraDays) && extraDays > 0 && journey && (
              <p className="text-xs text-muted-foreground">
                Total {duration + extraDays} days · Ends{" "}
                {prettyDate(
                  shiftDay(journey.startDate, duration + extraDays - 1)
                )}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={saving}
                onClick={() => setExtending(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={
                  saving ||
                  !Number.isInteger(extraDays) ||
                  extraDays < 1 ||
                  extraDays > 365 ||
                  duration + extraDays > 3650
                }
              >
                Extend
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
      <Dialog
        open={creating}
        onOpenChange={(open) => {
          if (!saving) setCreating(open);
        }}
      >
        <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add a 30-day journey</DialogTitle>
            <DialogDescription>
              Your new journey will appear here. Check in manually each day.
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (title.trim() && createDate && !saving) void start();
            }}
          >
            <label className="block text-sm font-medium">
              Journey name
              <Input
                autoFocus
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={100}
                required
                placeholder="e.g. 30 days of reading"
                className="mt-2"
                disabled={saving}
              />
            </label>
            <label className="block text-sm font-medium">
              Start date
              <Input
                type="date"
                value={createDate}
                required
                onChange={(e) => setCreateDate(e.target.value)}
                className="mt-2"
                disabled={saving}
              />
            </label>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setCreating(false)}
                disabled={saving}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={saving || !title.trim() || !createDate}
              >
                {saving ? "Saving…" : "Create and start"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
      <Dialog
        open={!!editing}
        onOpenChange={(open) => {
          if (!open && !saving) setEditing(null);
        }}
      >
        <DialogContent className="sm:max-w-md sm:rounded-2xl">
          <DialogHeader>
            <DialogTitle>Edit journey</DialogTitle>
            <DialogDescription>
              Change the name or start date. Check-ins within the new date range will be kept.
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={async (event) => {
              event.preventDefault();
              if (!editing || !editTitle.trim() || !editDate || saving) return;
              const next = editJourney30(editing, editTitle, editDate);
              const removed =
                editing.checkedDates.length - next.checkedDates.length;
              if (
                removed &&
                !window.confirm(
                  `Changing the start date will remove ${removed} check-ins outside the new ${journeyDuration(editing)} day period. Continue?`
                )
              )
                return;
              if (
                await save((items) =>
                  updateJourney30(items, editing.id, (current) =>
                    editJourney30(current, editTitle, editDate)
                  )
                )
              )
                setEditing(null);
            }}
          >
            <label className="block text-sm font-medium">
              Journey name
              <Input
                value={editTitle}
                maxLength={100}
                required
                disabled={saving}
                onChange={(event) => setEditTitle(event.target.value)}
                className="mt-2"
              />
            </label>
            <label className="block text-sm font-medium">
              Start date
              <Input
                type="date"
                value={editDate}
                required
                disabled={saving}
                onChange={(event) => setEditDate(event.target.value)}
                className="mt-2"
              />
            </label>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="ghost"
                disabled={saving}
                onClick={() => setEditing(null)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={saving || !editTitle.trim() || !editDate}
              >
                Save changes
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}
