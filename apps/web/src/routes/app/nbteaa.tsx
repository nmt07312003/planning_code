import * as React from "react";
import { format, parseISO } from "date-fns";
import {
  Check,
  Droplets,
  Flame,
  ImagePlus,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  Settings2,
  Sprout,
  Trash2,
  Trophy,
} from "lucide-react";
import type {
  GardenPlant,
  GardenPlantKind,
  GardenTask,
} from "@open-sunsama/types";
import { MiniPlantIcon, PlantArtwork } from "@/components/garden/plant-artwork";
import { Sticker } from "@/components/stickers";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
} from "@/components/ui";
import { usePersonalGarden } from "@/hooks/usePersonalGarden";
import { toast } from "@/hooks/use-toast";
import { calendarDay } from "@/lib/planning-streak";
import {
  GARDEN_PLANTS,
  gardenStats,
  upsertGardenTask,
  deleteGardenPlant,
  restoreGardenPlant,
  type DeletedGardenPlant,
} from "@/lib/personal-garden";
import { prepareGardenImage } from "@/lib/garden-image";
import { getApiClient } from "@/lib/api";
import { cn } from "@/lib/utils";

export default function NbteaaPage() {
  const garden = usePersonalGarden();
  const { activePlant, harvests, dailyGoal } = garden.garden,
    cap = garden.garden.dailyCap ?? 3,
    xpPerWater = garden.garden.xpPerWater ?? 20;
  const stats = React.useMemo(
    () =>
      activePlant
        ? gardenStats(
            activePlant,
            garden.tasks,
            garden.now,
            garden.timeZone,
            garden.garden
          )
        : null,
    [activePlant, garden.tasks, garden.now, garden.timeZone, garden.garden]
  );
  const [plantMode, setPlantMode] = React.useState<"new" | "edit" | null>(null),
    [settingsOpen, setSettingsOpen] = React.useState(false),
    [planOpen, setPlanOpen] = React.useState(false);
  const [plantName, setPlantName] = React.useState("Mầm chăm chỉ"),
    [kind, setKind] = React.useState<GardenPlantKind>("flower"),
    [targetDays, setTargetDays] = React.useState(7),
    [targetWaterings, setTargetWaterings] = React.useState(15);
  const [imageId, setImageId] = React.useState<string | null>(null),
    [imageDraft, setImageDraft] = React.useState<string | null>(null),
    [photoBusy, setPhotoBusy] = React.useState(false);
  const photoVersion = React.useRef(0),
    submitting = React.useRef(false);
  const [planDate, setPlanDate] = React.useState(() =>
      calendarDay(garden.now, garden.timeZone)
    ),
    [allDates, setAllDates] = React.useState(false),
    [showTrash, setShowTrash] = React.useState(false);
  const [editingTask, setEditingTask] = React.useState<string | null>(null),
    [title, setTitle] = React.useState(""),
    [notes, setNotes] = React.useState(""),
    [draftDate, setDraftDate] = React.useState(planDate);
  const [draftGoal, setDraftGoal] = React.useState(dailyGoal),
    [draftCap, setDraftCap] = React.useState(cap),
    [draftXp, setDraftXp] = React.useState(xpPerWater);
  const busy = garden.saving || photoBusy;
  const [deletingPlant, setDeletingPlant] =
    React.useState<DeletedGardenPlant | null>(null);
  const [deletedPlant, setDeletedPlant] =
    React.useState<DeletedGardenPlant | null>(null);
  const visibleTasks = garden.tasks
    .filter((t) =>
      showTrash
        ? !!t.deletedAt
        : !t.deletedAt && (allDates || t.scheduledDate === planDate)
    )
    .sort(
      (a, b) =>
        Number(!!a.completedAt) - Number(!!b.completedAt) ||
        a.scheduledDate.localeCompare(b.scheduledDate) ||
        a.createdAt.localeCompare(b.createdAt)
    );
  const openPlant = (p?: GardenPlant) => {
    setPlantName(p?.name ?? "Mầm chăm chỉ");
    setKind(p?.kind ?? "flower");
    setTargetDays(p?.targetDays ?? GARDEN_PLANTS[p?.kind ?? "flower"].days);
    setTargetWaterings(
      p?.targetWaterings ?? GARDEN_PLANTS[p?.kind ?? "flower"].waterings
    );
    setImageId(p?.imageId ?? null);
    setImageDraft(null);
    setPlantMode(p ? "edit" : "new");
  };
  const draftPlanId = React.useRef<string>(crypto.randomUUID());
  const openPlan = (task?: GardenTask) => {
    draftPlanId.current = task?.id ?? crypto.randomUUID();
    setEditingTask(task?.id ?? null);
    setTitle(task?.title ?? "");
    setNotes(task?.notes ?? "");
    setDraftDate(task?.scheduledDate ?? planDate);
    setPlanOpen(true);
  };
  const choosePhoto = async (file?: File) => {
    if (!file) return;
    const version = ++photoVersion.current;
    setPhotoBusy(true);
    try {
      const data = await prepareGardenImage(file);
      if (version === photoVersion.current) setImageDraft(data);
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Chưa đọc được ảnh",
        description:
          error instanceof Error ? error.message : "Thử ảnh khác nhé.",
      });
    } finally {
      if (version === photoVersion.current) setPhotoBusy(false);
    }
  };
  const savePlant = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submitting.current || busy || !plantName.trim()) return;
    submitting.current = true;
    setPhotoBusy(true);
    try {
      let photo = imageId;
      if (imageDraft) {
        const r = await getApiClient().post<{
          success: boolean;
          data: { id: string };
        }>("garden/images", { imageData: imageDraft });
        photo = r.data.id;
        setImageId(photo);
        setImageDraft(null);
      }
      const ok = await garden.save((current) => {
        if (plantMode === "new" && current.activePlant)
          throw new Error("Bạn đang chăm một cây rồi.");
        if (plantMode === "edit" && current.activePlant?.id !== activePlant?.id)
          throw new Error("Cây vừa thay đổi, mở lại tùy chỉnh nhé.");
        return {
          ...current,
          activePlant: {
            id:
              plantMode === "edit"
                ? current.activePlant!.id
                : crypto.randomUUID(),
            plantedAt:
              plantMode === "edit"
                ? current.activePlant!.plantedAt
                : new Date().toISOString(),
            name: plantName.trim(),
            kind,
            imageId: photo,
            targetDays,
            targetWaterings,
          },
        };
      });
      if (ok) {
        setPlantMode(null);
        toast({
          title:
            plantMode === "new"
              ? "Đã gieo một mầm nhỏ 🌱"
              : "Đã lưu cây của bạn",
        });
      }
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Chưa lưu được ảnh cây",
        description:
          error instanceof Error
            ? error.message
            : "Ảnh đang chọn vẫn được giữ để thử lại.",
      });
    } finally {
      setPhotoBusy(false);
      submitting.current = false;
    }
  };
  const harvest = async () => {
    if (!activePlant || !stats?.ready) return;
    const ok = await garden.save((current) => {
      if (current.activePlant?.id !== activePlant.id)
        throw new Error("Cây vừa thay đổi, tải lại nhé.");
      if (current.harvests.length >= 100)
        throw new Error("Vườn đã có 100 cây trưởng thành.");
      return {
        ...current,
        activePlant: null,
        harvests: [
          ...current.harvests,
          {
            ...activePlant,
            harvestedAt: new Date().toISOString(),
            waterings: stats.waterings,
            careDays: stats.careDays,
            xp: stats.xp,
          },
        ],
      };
    });
    if (ok) toast({ title: "Cây đã về vườn kỷ niệm 🌿" });
  };
  const savePlan = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!title.trim()) return;
    const id = draftPlanId.current;
    const ok = await garden.save((current) =>
      upsertGardenTask(
        current,
        { id, title, scheduledDate: draftDate, notes },
        new Date().toISOString()
      )
    );
    if (ok) {
      setPlanOpen(false);
      setPlanDate(draftDate);
      setShowTrash(false);
      toast({
        title: editingTask
          ? "Đã sửa kế hoạch"
          : "Đã thêm kế hoạch riêng cho nbteaa",
      });
    }
  };
  const changeTask = async (
    id: string,
    patch: Partial<Pick<GardenTask, "completedAt" | "deletedAt">>
  ) =>
    garden.save((current) => ({
      ...current,
      tasks: (current.tasks ?? []).map((t) =>
        t.id === id ? { ...t, ...patch } : t
      ),
    }));
  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-pastel-mint-fg">
              GÓC NHỎ CỦA BẠN
            </p>
            <h1 className="mt-1 text-xl font-semibold">Dành cho nbteaa 🌱</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Kế hoạch riêng, khu vườn riêng. Lớn lên theo nhịp của bạn.
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => {
              setDraftGoal(dailyGoal);
              setDraftCap(cap);
              setDraftXp(xpPerWater);
              setSettingsOpen(true);
            }}
          >
            <Settings2 className="mr-1.5 h-4 w-4" />
            Tùy chỉnh khu vườn
          </Button>
        </header>
        {deletedPlant && (
          <div
            role="status"
            className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/60 bg-pastel-violet/30 px-4 py-3 text-sm"
          >
            <span>
              Đã xóa “{deletedPlant.plant.name}”. Các kế hoạch của bạn vẫn được
              giữ.
            </span>
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={async () => {
                if (
                  await garden.save((current) =>
                    restoreGardenPlant(current, deletedPlant)
                  )
                )
                  setDeletedPlant(null);
              }}
            >
              <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
              Hoàn tác xóa cây
            </Button>
          </div>
        )}
        <div className="mt-5 grid items-start gap-5 xl:grid-cols-[minmax(0,1.25fr)_minmax(340px,1fr)]">
          <section
            aria-label="Cây đang chăm"
            className="overflow-hidden rounded-2xl border border-border/60 bg-card"
          >
            <div className="relative bg-gradient-to-b from-pastel-mint/35 via-pastel-mint/10 to-card px-4 pt-4">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="rounded-full bg-card/80 px-3 py-1.5 text-pastel-mint-fg">
                  {stats?.stage ?? "Một mầm nhỏ đang chờ bạn"}
                </span>
                {activePlant && (
                  <div className="flex flex-wrap justify-end gap-1">
                    <button
                      type="button"
                      disabled={busy}
                      className="flex items-center gap-1 rounded-lg px-2 py-2 text-muted-foreground hover:bg-muted"
                      onClick={() => openPlant(activePlant)}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Sửa cây & ảnh
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      className="flex items-center gap-1 rounded-lg px-2 py-2 text-destructive hover:bg-destructive/10"
                      onClick={() =>
                        setDeletingPlant({
                          source: "active",
                          plant: activePlant,
                        })
                      }
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Xóa cây
                    </button>
                  </div>
                )}
              </div>
              <PlantArtwork
                imageId={activePlant?.imageId}
                kind={activePlant?.kind ?? "flower"}
                progress={stats?.progress ?? 0.35}
                moisture={stats?.moisture ?? 100}
                label={
                  activePlant
                    ? `${activePlant.name}: ${stats?.stage}`
                    : "Khu vườn với mầm cây nhỏ"
                }
              />
              <div className="pointer-events-none absolute bottom-2 right-4 flex items-center gap-1 text-[10px] text-muted-foreground/60">
                <Sticker name="bunny" size={28} />
                nbteaa’s little garden
              </div>
            </div>
            <div className="p-4 sm:p-5">
              {activePlant && stats ? (
                <>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="break-words text-lg font-semibold">
                        {activePlant.name}
                      </h2>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {GARDEN_PLANTS[activePlant.kind].label} · Mục tiêu do
                        bạn chọn
                      </p>
                    </div>
                    <span className="rounded-full bg-pastel-lemon px-2.5 py-1 text-xs font-medium text-pastel-lemon-fg">
                      {stats.xp} XP
                    </span>
                  </div>
                  <div className="mt-4 flex justify-between text-xs">
                    <span className="text-muted-foreground">
                      Tiến độ trưởng thành
                    </span>
                    <span>{Math.floor(stats.progress * 100)}%</span>
                  </div>
                  <div
                    role="progressbar"
                    aria-label="Tiến độ cây"
                    aria-valuenow={Math.floor(stats.progress * 100)}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    className="mt-2 h-2 overflow-hidden rounded-full bg-muted"
                  >
                    <div
                      className="h-full rounded-full bg-pastel-mint-fg transition-all motion-reduce:transition-none"
                      style={{ width: `${stats.progress * 100}%` }}
                    />
                  </div>
                  <p className="mt-2 text-xs text-muted-foreground">
                    {stats.waterings}/{stats.targetWaterings} lượt tưới ·{" "}
                    {stats.careDays}/{stats.targetDays} ngày chăm
                  </p>
                  <div className="mt-4 grid grid-cols-3 gap-2">
                    <Metric
                      icon={Droplets}
                      label="Độ ẩm"
                      value={`${stats.moisture}%`}
                      color="bg-pastel-sky text-pastel-sky-fg"
                    />
                    <Metric
                      icon={Check}
                      label="Tưới hôm nay"
                      value={`${stats.todayWater}/${cap}`}
                      color="bg-pastel-mint text-pastel-mint-fg"
                    />
                    <Metric
                      icon={Flame}
                      label="Chuỗi chăm"
                      value={`${stats.streak} ngày`}
                      color="bg-pastel-peach text-pastel-peach-fg"
                    />
                  </div>
                  <p className="mt-4 text-sm leading-6 text-muted-foreground">
                    {stats.ready
                      ? "Cây đã lớn rồi! Đưa cây về vườn để gieo một mầm mới nhé."
                      : stats.todayWater >= cap
                        ? "Hôm nay đủ nước rồi. Mình vẫn có thể hoàn thành những kế hoạch còn lại nhé."
                        : stats.dryDays >= 2
                          ? "Cây hơi khát một chút. Một việc nhỏ trong khu vườn là đủ để bắt đầu lại."
                          : stats.todayWater >= dailyGoal
                            ? "Chăm cây tốt lắm. Từng chút một cũng là tiến bộ!"
                            : `Hoàn thành ${dailyGoal - stats.todayWater} kế hoạch nữa để đạt mục tiêu hôm nay.`}
                  </p>
                  {stats.ready && (
                    <Button
                      className="mt-3 w-full"
                      disabled={busy}
                      onClick={() => void harvest()}
                    >
                      <Trophy className="mr-2 h-4 w-4" />
                      Đưa cây về vườn
                    </Button>
                  )}
                </>
              ) : (
                <div className="text-center">
                  <h2 className="text-lg font-semibold">
                    Trồng một điều dễ thương nhé?
                  </h2>
                  <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-muted-foreground">
                    Chọn cây có sẵn hoặc tải ảnh cây bạn thích. Mỗi kế hoạch
                    hoàn thành ở đây sẽ góp nước cho cây.
                  </p>
                  <Button
                    className="mt-4"
                    disabled={busy || garden.isPending}
                    onClick={() => openPlant()}
                  >
                    <Sprout className="mr-2 h-4 w-4" />
                    {harvests.length ? "Trồng cây mới" : "Trồng cây đầu tiên"}
                  </Button>
                </div>
              )}
            </div>
          </section>
          <section
            aria-label="Kế hoạch riêng của nbteaa"
            className="min-w-0 rounded-2xl border border-border/60 bg-card p-4 sm:p-5"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold">Kế hoạch của nbteaa</h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  Lập kế hoạch và chăm cây ngay tại đây.
                </p>
              </div>
              <Sticker name="workhard" size={48} tilt={-5} />
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <label className="min-w-0 flex-1 text-xs text-muted-foreground">
                Ngày kế hoạch
                <Input
                  type="date"
                  className="mt-1"
                  value={planDate}
                  onChange={(e) => {
                    if (e.target.value) {
                      setPlanDate(e.target.value);
                      setAllDates(false);
                      setShowTrash(false);
                    }
                  }}
                />
              </label>
              <Button
                size="sm"
                className="mt-5"
                disabled={busy || garden.isPending}
                onClick={() => openPlan()}
              >
                <Plus className="mr-1 h-4 w-4" />
                Thêm kế hoạch
              </Button>
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex gap-1">
                <button
                  type="button"
                  aria-pressed={allDates && !showTrash}
                  className={cn(
                    "rounded-lg px-2 py-2",
                    allDates && !showTrash
                      ? "bg-primary/10 text-primary"
                      : "text-muted-foreground"
                  )}
                  onClick={() => {
                    setAllDates((v) => !v);
                    setShowTrash(false);
                  }}
                >
                  Tất cả ngày
                </button>
                <button
                  type="button"
                  aria-pressed={showTrash}
                  className={cn(
                    "rounded-lg px-2 py-2",
                    showTrash
                      ? "bg-primary/10 text-primary"
                      : "text-muted-foreground"
                  )}
                  onClick={() => setShowTrash((v) => !v)}
                >
                  Đã ẩn ({garden.tasks.filter((t) => t.deletedAt).length})
                </button>
              </div>
              <span className="text-muted-foreground" role="status">
                {garden.saving
                  ? "Đang lưu…"
                  : `${visibleTasks.filter((t) => t.completedAt).length}/${visibleTasks.length} việc đã xong`}
              </span>
            </div>
            {garden.isPending ? (
              <p role="status" className="py-6 text-sm text-muted-foreground">
                Đang tải kế hoạch riêng…
              </p>
            ) : (
              <ul className="mt-2 max-h-[520px] space-y-2 overflow-y-auto">
                {visibleTasks.map((task) => (
                  <li
                    key={task.id}
                    className="flex items-start gap-3 rounded-xl bg-muted/50 p-3"
                  >
                    {!showTrash && (
                      <input
                        type="checkbox"
                        aria-label={`Hoàn thành ${task.title}`}
                        checked={!!task.completedAt}
                        disabled={busy}
                        onChange={(e) =>
                          void changeTask(task.id, {
                            completedAt: e.target.checked
                              ? new Date().toISOString()
                              : null,
                          })
                        }
                        className="mt-1 h-4 w-4 shrink-0 accent-primary"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <button
                        disabled={busy || showTrash}
                        onClick={() => openPlan(task)}
                        className={cn(
                          "w-full break-words text-left text-sm hover:text-primary",
                          task.completedAt &&
                            "text-muted-foreground line-through"
                        )}
                      >
                        {task.title}
                      </button>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {format(parseISO(task.scheduledDate), "d/M/yyyy")}
                        {task.completedAt ? " · Đã hoàn thành" : ""}
                      </p>
                      {task.notes && (
                        <p className="mt-1 whitespace-pre-wrap break-words text-xs text-muted-foreground">
                          {task.notes}
                        </p>
                      )}
                    </div>
                    {showTrash ? (
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Khôi phục ${task.title}`}
                        disabled={busy}
                        onClick={() =>
                          void changeTask(task.id, { deletedAt: null })
                        }
                      >
                        <RotateCcw className="h-4 w-4" />
                      </Button>
                    ) : (
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Ẩn kế hoạch ${task.title}`}
                        disabled={busy}
                        onClick={() =>
                          void changeTask(task.id, {
                            deletedAt: new Date().toISOString(),
                          })
                        }
                      >
                        <Trash2 className="h-3.5 w-3.5 text-muted-foreground" />
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {!garden.isPending && !visibleTasks.length && (
              <div className="py-8 text-center">
                <Sprout className="mx-auto h-7 w-7 text-pastel-mint-fg" />
                <p className="mt-3 text-sm text-muted-foreground">
                  {showTrash
                    ? "Chưa có kế hoạch nào bị ẩn."
                    : "Thêm một kế hoạch nhỏ cho khu vườn nhé."}
                </p>
              </div>
            )}
            <p className="mt-4 rounded-xl bg-pastel-violet/20 p-3 text-xs leading-5 text-muted-foreground">
              Kế hoạch ở đây được lưu riêng trong “Dành cho nbteaa”. Bấm tên kế
              hoạch để sửa nội dung, ghi chú hoặc ngày thực hiện.
            </p>
          </section>
        </div>
        <p className="mt-5 rounded-2xl border border-border/60 bg-card p-4 text-xs leading-6 text-muted-foreground">
          <span className="font-medium text-foreground">
            Một kế hoạch hoàn thành = 1 lượt tưới + {xpPerWater} XP.
          </span>{" "}
          Tối đa {cap} lượt/ngày; đạt {dailyGoal} kế hoạch/ngày để giữ chuỗi
          chăm cây. Chỉ tính kế hoạch trong module này từ lúc trồng cây. Bỏ đánh
          dấu hoàn thành hoặc ẩn kế hoạch sẽ tính lại tiến độ. Bỏ lỡ ngày chăm
          chỉ làm cây hơi khát, XP đã tích lũy vẫn được giữ.
        </p>
        <section aria-label="Vườn cây kỷ niệm" className="mt-5">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <Sprout className="h-5 w-5 text-pastel-mint-fg" />
            Vườn cây kỷ niệm{" "}
            <span className="text-xs font-normal text-muted-foreground">
              {harvests.length} cây
            </span>
          </h2>
          {!harvests.length ? (
            <p className="mt-2 text-sm text-muted-foreground">
              Những cây trưởng thành sẽ lưu lại ở đây.
            </p>
          ) : (
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {[...harvests].reverse().map((p) => (
                <article
                  key={p.id}
                  className="overflow-hidden rounded-2xl border border-border/60 bg-card"
                >
                  <PlantArtwork
                    imageId={p.imageId}
                    kind={p.kind}
                    progress={1}
                    label={`${p.name} đã trưởng thành`}
                  />
                  <div className="px-3 pb-4">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="break-words text-sm font-medium">
                        {p.name}
                      </h3>
                      <button
                        type="button"
                        disabled={busy}
                        aria-label={`Xóa cây kỷ niệm ${p.name}`}
                        title="Xóa cây kỷ niệm"
                        className="shrink-0 rounded-lg p-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                        onClick={() =>
                          setDeletingPlant({ source: "harvest", plant: p })
                        }
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {p.careDays} ngày chăm · {p.xp ?? p.waterings * 20} XP
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Về vườn {format(parseISO(p.harvestedAt), "d/M/yyyy")}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
        <Dialog
          open={!!plantMode}
          onOpenChange={(open) => {
            if (!busy && !open) setPlantMode(null);
          }}
        >
          <DialogContent className="max-h-[90dvh] overflow-y-auto sm:rounded-2xl">
            <form
              className="space-y-4"
              onSubmit={(event) => void savePlant(event)}
            >
              <DialogHeader>
                <DialogTitle>
                  {plantMode === "edit"
                    ? "Tùy chỉnh cây & ảnh"
                    : "Trồng cây của mình 🌱"}
                </DialogTitle>
                <DialogDescription>
                  Đặt tên, chọn hình và điều chỉnh mốc trưởng thành theo ý bạn.
                </DialogDescription>
              </DialogHeader>
              <label className="block text-sm">
                Tên cây
                <Input
                  value={plantName}
                  maxLength={100}
                  required
                  onChange={(e) => setPlantName(e.target.value)}
                  className="mt-1"
                  disabled={busy}
                />
              </label>
              <div
                className="grid grid-cols-2 gap-2 sm:grid-cols-4"
                role="radiogroup"
                aria-label="Loại cây"
              >
                {(Object.keys(GARDEN_PLANTS) as GardenPlantKind[]).map((k) => (
                  <button
                    key={k}
                    type="button"
                    role="radio"
                    aria-checked={kind === k}
                    disabled={busy}
                    onClick={() => {
                      setKind(k);
                      if (k !== "custom") {
                        setTargetDays(GARDEN_PLANTS[k].days);
                        setTargetWaterings(GARDEN_PLANTS[k].waterings);
                      }
                    }}
                    className={cn(
                      "rounded-xl border p-3 text-center",
                      kind === k
                        ? "border-primary bg-primary/5"
                        : "border-border/60"
                    )}
                  >
                    <span
                      className="flex h-12 items-center justify-center text-2xl"
                      aria-hidden="true"
                    >
                      {k === "custom" ? (
                        <MiniPlantIcon />
                      ) : (
                        GARDEN_PLANTS[k].emoji
                      )}
                    </span>
                    <span className="mt-1 block text-xs">
                      {GARDEN_PLANTS[k].label}
                    </span>
                  </button>
                ))}
              </div>
              {kind === "custom" && (
                <p className="rounded-xl bg-pastel-mint/20 p-3 text-xs leading-5 text-muted-foreground">
                  Cây tự tạo dùng icon cây mini. Bạn tự đặt tên và mục tiêu bên
                  dưới; thêm ảnh riêng nếu thích.
                </p>
              )}
              <div className="rounded-xl border border-dashed border-border p-3">
                <label className="block text-sm font-medium">
                  <span className="flex items-center gap-2">
                    <ImagePlus className="h-4 w-4" />
                    Ảnh cây của bạn
                  </span>
                  <input
                    aria-label="Tải ảnh cây"
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="mt-2 block w-full text-xs file:mr-3 file:rounded-lg file:border-0 file:bg-muted file:px-3 file:py-2 file:text-foreground"
                    disabled={busy}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      void choosePhoto(file);
                    }}
                  />
                </label>
                <p className="mt-2 text-xs text-muted-foreground">
                  PNG, JPG hoặc WebP, tối đa 10 MB. Ảnh được tối ưu trước khi
                  lưu.
                </p>
                {photoBusy && (
                  <p
                    role="status"
                    className="mt-2 text-xs text-muted-foreground"
                  >
                    Đang xử lý ảnh…
                  </p>
                )}
                {(imageDraft || imageId) && (
                  <>
                    <PlantArtwork
                      imageId={imageId}
                      imageData={imageDraft}
                      kind={kind}
                      label="Ảnh cây đang chọn"
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={busy}
                      onClick={() => {
                        setImageDraft(null);
                        setImageId(null);
                      }}
                    >
                      <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                      Gỡ ảnh · dùng cây minh họa
                    </Button>
                  </>
                )}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="text-sm">
                  Số ngày chăm để lớn
                  <Input
                    type="number"
                    min={1}
                    max={365}
                    required
                    value={targetDays}
                    onChange={(e) => setTargetDays(Number(e.target.value))}
                    className="mt-1"
                    disabled={busy}
                  />
                </label>
                <label className="text-sm">
                  Số lượt tưới để lớn
                  <Input
                    type="number"
                    min={1}
                    max={10000}
                    required
                    value={targetWaterings}
                    onChange={(e) => setTargetWaterings(Number(e.target.value))}
                    className="mt-1"
                    disabled={busy}
                  />
                </label>
              </div>
              <DialogFooter>
                <Button
                  type="button"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => setPlantMode(null)}
                >
                  Hủy
                </Button>
                <Button type="submit" disabled={busy || !plantName.trim()}>
                  {busy ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <Sprout className="mr-2 h-4 w-4" />
                  )}
                  {plantMode === "edit" ? "Lưu cây" : "Gieo hạt"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
        <Dialog
          open={settingsOpen}
          onOpenChange={(open) => {
            if (!busy) setSettingsOpen(open);
          }}
        >
          <DialogContent className="sm:rounded-2xl">
            <form
              className="space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
                if (draftCap < draftGoal) return;
                void garden
                  .save((current) => ({
                    ...current,
                    dailyGoal: draftGoal,
                    dailyCap: draftCap,
                    xpPerWater: draftXp,
                  }))
                  .then((ok) => {
                    if (ok) setSettingsOpen(false);
                  });
              }}
            >
              <DialogHeader>
                <DialogTitle>Tùy chỉnh khu vườn</DialogTitle>
                <DialogDescription>
                  Chọn mục tiêu và phần thưởng vừa sức với mình.
                </DialogDescription>
              </DialogHeader>
              <div className="grid grid-cols-2 gap-3">
                <label className="text-sm">
                  Mục tiêu việc mỗi ngày
                  <Input
                    type="number"
                    min={1}
                    max={100}
                    required
                    className="mt-1"
                    value={draftGoal}
                    disabled={busy}
                    onChange={(e) => setDraftGoal(Number(e.target.value))}
                  />
                </label>
                <label className="text-sm">
                  Lượt tưới tối đa mỗi ngày
                  <Input
                    type="number"
                    min={1}
                    max={100}
                    required
                    className="mt-1"
                    value={draftCap}
                    disabled={busy}
                    onChange={(e) => setDraftCap(Number(e.target.value))}
                  />
                </label>
              </div>
              <label className="block text-sm">
                XP cho mỗi lượt tưới
                <Input
                  type="number"
                  min={1}
                  max={1000}
                  required
                  className="mt-1"
                  value={draftXp}
                  disabled={busy}
                  onChange={(e) => setDraftXp(Number(e.target.value))}
                />
              </label>
              {draftCap < draftGoal && (
                <p role="alert" className="text-xs text-destructive">
                  Lượt tưới tối đa cần bằng hoặc lớn hơn mục tiêu mỗi ngày.
                </p>
              )}
              <p className="text-xs leading-5 text-muted-foreground">
                Đổi mục tiêu sẽ tính lại cây đang chăm. Cây đã về vườn giữ
                nguyên thành tích.
              </p>
              <DialogFooter>
                <Button
                  type="button"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => setSettingsOpen(false)}
                >
                  Hủy
                </Button>
                <Button type="submit" disabled={busy || draftCap < draftGoal}>
                  Lưu tùy chỉnh
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
        <Dialog
          open={planOpen}
          onOpenChange={(open) => {
            if (!busy) setPlanOpen(open);
          }}
        >
          <DialogContent className="sm:rounded-2xl">
            <form
              className="space-y-4"
              onSubmit={(event) => void savePlan(event)}
            >
              <DialogHeader>
                <DialogTitle>
                  {editingTask ? "Sửa kế hoạch riêng" : "Thêm kế hoạch riêng"}
                </DialogTitle>
                <DialogDescription>
                  Kế hoạch được lưu trong module Dành cho nbteaa.
                </DialogDescription>
              </DialogHeader>
              <label className="block text-sm">
                Mình muốn làm gì?
                <Input
                  value={title}
                  maxLength={500}
                  required
                  className="mt-1"
                  disabled={busy}
                  onChange={(e) => setTitle(e.target.value)}
                  autoFocus
                />
              </label>
              <label className="block text-sm">
                Ngày thực hiện
                <Input
                  type="date"
                  value={draftDate}
                  required
                  className="mt-1"
                  disabled={busy}
                  onChange={(e) => setDraftDate(e.target.value)}
                />
              </label>
              <label className="block text-sm">
                Ghi chú
                <textarea
                  className="mt-1 min-h-24 w-full rounded-lg border border-input bg-background p-3 text-sm"
                  maxLength={5000}
                  value={notes}
                  disabled={busy}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Thêm chi tiết theo cách của bạn…"
                />
              </label>
              <DialogFooter>
                <Button
                  type="button"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => setPlanOpen(false)}
                >
                  Hủy
                </Button>
                <Button type="submit" disabled={busy || !title.trim()}>
                  {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  {editingTask ? "Lưu kế hoạch" : "Thêm kế hoạch"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
        <Dialog
          open={!!deletingPlant}
          onOpenChange={(open) => {
            if (!open && !busy) setDeletingPlant(null);
          }}
        >
          <DialogContent className="sm:max-w-md sm:rounded-2xl">
            <DialogHeader>
              <DialogTitle>
                Xóa cây{" "}
                {deletingPlant?.source === "harvest" ? "kỷ niệm" : "đang chăm"}?
              </DialogTitle>
              <DialogDescription>
                Bỏ “{deletingPlant?.plant.name}” khỏi khu vườn. Kế hoạch và các
                cây khác vẫn được giữ. Bạn có thể hoàn tác ngay trên trang này
                sau khi xóa.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button
                variant="ghost"
                disabled={busy}
                onClick={() => setDeletingPlant(null)}
              >
                Hủy
              </Button>
              <Button
                variant="destructive"
                disabled={busy}
                onClick={async () => {
                  if (!deletingPlant) return;
                  let snapshot = deletingPlant;
                  const ok = await garden.save((current) => {
                    const result = deleteGardenPlant(current, deletingPlant);
                    snapshot = result.deleted;
                    return result.garden;
                  });
                  if (ok) {
                    setDeletedPlant(snapshot);
                    setDeletingPlant(null);
                  }
                }}
              >
                {busy ? "Đang xóa…" : "Xóa cây"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
}
function Metric({
  icon: Icon,
  label,
  value,
  color,
}: {
  icon: typeof Check;
  label: string;
  value: string;
  color: string;
}) {
  return (
    <div className={cn("rounded-xl p-2.5", color)}>
      <Icon className="h-4 w-4" />
      <p className="mt-2 text-base font-semibold tabular-nums">{value}</p>
      <p className="mt-0.5 text-[11px] opacity-80">{label}</p>
    </div>
  );
}
