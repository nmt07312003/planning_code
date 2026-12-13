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
          "Tối đa 30 hành trình. Bạn hãy xóa bớt trước khi tạo thêm nhé."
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
          "Máy chủ chưa lưu đủ hành trình. Hãy cập nhật cả API rồi thử lại."
        );
      return true;
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Chưa lưu được hành trình",
        description:
          error instanceof Error
            ? error.message
            : "Bạn thử lại nhé. Dấu check cũ vẫn được giữ.",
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
      title: title.trim() || "Hành trình của mình",
      startDate: createDate,
      checkedDates: [],
    };
    if (await save((items) => [...items, item])) {
      setSelectedId(item.id);
      setCreating(false);
      toast({
        title: "Đã tạo hành trình",
        description:
          "Hành trình đã hiện bên dưới. Bạn có thể check ngày đầu khi sẵn sàng.",
      });
    }
  };

  return (
    <section
      className="mt-6 min-w-0 rounded-2xl border border-border/60 bg-card bg-gradient-to-br from-pastel-violet/30 to-transparent p-5"
      aria-label="Hành trình mỗi ngày"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <CalendarCheck className="h-5 w-5 text-primary" />
            Hành trình mỗi ngày
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Một chút đều đặn mỗi ngày. Bạn tự check, độc lập với công việc và
            Giữ chuỗi.
          </p>
        </div>
        <Sticker name="cap" size={42} tilt={8} />
      </div>
      <div
        className="mt-4 flex flex-wrap items-center gap-2"
        aria-label="Chọn hành trình"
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
          Thêm hành trình
        </Button>
      </div>
      {journeys.length >= 30 && (
        <p className="mt-2 text-xs text-muted-foreground">
          Đã đủ 30 hành trình. Xóa bớt để thêm hành trình mới.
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
              Sửa hành trình
            </Button>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {prettyDate(journey.startDate)} –{" "}
            {prettyDate(shiftDay(journey.startDate, duration - 1))}
          </p>
          <div className="mt-3 flex flex-wrap items-baseline gap-2">
            <strong className="text-2xl text-primary">
              {count}/{duration} ngày
            </strong>
            <span className="text-xs text-muted-foreground">
              {count === duration
                ? "Đã đạt đủ mục tiêu. Gia hạn để tiếp tục hành trình nhé!"
                : "Mỗi dấu check là một lần bạn dành thời gian cho mình."}
            </span>
          </div>
          <div
            className="mt-3 h-2 overflow-hidden rounded-full bg-muted"
            role="progressbar"
            aria-label="Tiến độ hành trình"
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
              Gia hạn hành trình
            </Button>
            {pages > 1 && (
              <div className="flex items-center gap-2 text-xs">
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label="30 ngày trước"
                  disabled={visiblePage === 0}
                  onClick={() => setPage(visiblePage - 1)}
                >
                  ‹
                </Button>
                <span>
                  Ngày {visiblePage * 30 + 1}–
                  {Math.min(duration, (visiblePage + 1) * 30)} / {duration}
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label="30 ngày tiếp"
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
                aria-label={`Ngày ${day.number}, ${prettyDate(day.date)}${day.today ? ", hôm nay" : ""}${day.checked ? ", đã check" : ""}`}
                title={`${prettyDate(day.date)} · ${day.future ? "Chưa đến ngày" : day.checked ? "Bấm để bỏ check" : "Bấm để check"}`}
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
                ? "Đang lưu…"
                : "Viền sáng là hôm nay. Có thể check bù ngày đã qua hoặc bấm lại để bỏ check; ngày tương lai chưa mở."}
            </p>
            <Button
              variant="ghost"
              size="sm"
              disabled={saving}
              aria-label={`Xóa hành trình ${journey.title}`}
              className="text-destructive hover:bg-destructive/10 hover:text-destructive"
              onClick={async () => {
                if (
                  window.confirm(
                    `Xóa “${journey.title}” và dấu check của hành trình này? Các hành trình khác vẫn được giữ.`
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
              Xóa hành trình
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={saving}
              onClick={() => {
                if (
                  window.confirm(
                    "Bắt đầu lại từ hôm nay? Tất cả dấu check của hành trình hiện tại sẽ được làm mới."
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
              Bắt đầu lại
            </Button>
          </div>
        </>
      ) : (
        <div className="mt-5 rounded-xl border border-dashed border-primary/25 p-5 text-center text-sm text-muted-foreground">
          Chưa có hành trình. Bấm “Thêm hành trình” để đặt tên và bắt đầu ngay
          tại đây.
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
            <DialogTitle>Gia hạn “{journey?.title}”</DialogTitle>
            <DialogDescription>
              Ngày bắt đầu và toàn bộ dấu check cũ được giữ nguyên. Các ngày mới
              nối sau ngày kết thúc hiện tại.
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
                  title: "Đã gia hạn hành trình",
                  description: "Dấu check và lịch sử cũ vẫn được giữ.",
                });
              }
            }}
          >
            <label className="block text-sm">
              Số ngày thêm
              <Input
                type="number"
                aria-label="Số ngày gia hạn hành trình"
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
                  +{amount} ngày
                </Button>
              ))}
            </div>
            {Number.isInteger(extraDays) && extraDays > 0 && journey && (
              <p className="text-xs text-muted-foreground">
                Tổng {duration + extraDays} ngày · Kết thúc{" "}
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
                Hủy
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
                Gia hạn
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
            <DialogTitle>Thêm hành trình 30 ngày</DialogTitle>
            <DialogDescription>
              Tạo xong, hành trình sẽ xuất hiện ngay trong mục này. Bạn tự check
              từng ngày.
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
              Tên hành trình
              <Input
                autoFocus
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={100}
                required
                placeholder="vd: 30 ngày đọc sách"
                className="mt-2"
                disabled={saving}
              />
            </label>
            <label className="block text-sm font-medium">
              Ngày bắt đầu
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
                Hủy
              </Button>
              <Button
                type="submit"
                disabled={saving || !title.trim() || !createDate}
              >
                {saving ? "Đang lưu…" : "Tạo & bắt đầu"}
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
            <DialogTitle>Sửa hành trình</DialogTitle>
            <DialogDescription>
              Đổi tên hoặc ngày bắt đầu. Dấu check còn nằm trong thời hạn sẽ
              được giữ.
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
                  `Đổi ngày bắt đầu sẽ bỏ ${removed} dấu check nằm ngoài khoảng ${journeyDuration(editing)} ngày mới. Tiếp tục?`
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
              Tên hành trình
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
              Ngày bắt đầu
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
                Hủy
              </Button>
              <Button
                type="submit"
                disabled={saving || !editTitle.trim() || !editDate}
              >
                Lưu thay đổi
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}
