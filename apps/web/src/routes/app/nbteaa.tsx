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
        title: "Unable to read this image",
        description:
          error instanceof Error ? error.message : "Try another image.",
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
          throw new Error("You’re already growing a plant.");
        if (plantMode === "edit" && current.activePlant?.id !== activePlant?.id)
          throw new Error("The plant has changed. Reopen the settings.");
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
              : "Plant saved",
        });
      }
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Unable to save the plant image",
        description:
          error instanceof Error
            ? error.message
            : "Your image is still selected. Try saving again.",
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
        throw new Error("The plant has changed. Reload the page.");
      if (current.harvests.length >= 100)
        throw new Error("Your garden already has 100 mature plants.");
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
    if (ok) toast({ title: "Plant moved to the memory garden 🌿" });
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
          ? "Plan updated"
          : "Personal plan added for nbteaa",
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
              YOUR LITTLE CORNER
            </p>
            <h1 className="mt-1 text-xl font-semibold">For nbteaa 🌱</h1>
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
            Customise garden
          </Button>
        </header>
        {deletedPlant && (
          <div
            role="status"
            className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/60 bg-pastel-violet/30 px-4 py-3 text-sm"
          >
            <span>
              Deleted “{deletedPlant.plant.name}”. Your plans are still saved.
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
              Undo plant deletion
            </Button>
          </div>
        )}
        <div className="mt-5 grid items-start gap-5 xl:grid-cols-[minmax(0,1.25fr)_minmax(340px,1fr)]">
          <section
            aria-label="Current plant"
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
                      Edit plant & photo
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
                      Delete plant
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
                    : "Garden with a seedling"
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
                        {GARDEN_PLANTS[activePlant.kind].label} · Custom goal
                      </p>
                    </div>
                    <span className="rounded-full bg-pastel-lemon px-2.5 py-1 text-xs font-medium text-pastel-lemon-fg">
                      {stats.xp} XP
                    </span>
                  </div>
                  <div className="mt-4 flex justify-between text-xs">
                    <span className="text-muted-foreground">
                      Growth progress
                    </span>
                    <span>{Math.floor(stats.progress * 100)}%</span>
                  </div>
                  <div
                    role="progressbar"
                    aria-label="Plant growth"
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
                    {stats.waterings}/{stats.targetWaterings} waterings ·{" "}
                    {stats.careDays}/{stats.targetDays} days of care
                  </p>
                  <div className="mt-4 grid grid-cols-3 gap-2">
                    <Metric
                      icon={Droplets}
                      label="Moisture"
                      value={`${stats.moisture}%`}
                      color="bg-pastel-sky text-pastel-sky-fg"
                    />
                    <Metric
                      icon={Check}
                      label="Waterings today"
                      value={`${stats.todayWater}/${cap}`}
                      color="bg-pastel-mint text-pastel-mint-fg"
                    />
                    <Metric
                      icon={Flame}
                      label="Care streak"
                      value={`${stats.streak} days`}
                      color="bg-pastel-peach text-pastel-peach-fg"
                    />
                  </div>
                  <p className="mt-4 text-sm leading-6 text-muted-foreground">
                    {stats.ready
                      ? "Your plant is fully grown! Move it to the garden to plant a new seed."
                      : stats.todayWater >= cap
                        ? "All watered for today. You can still finish your remaining plans."
                        : stats.dryDays >= 2
                          ? "Your plant needs water. Complete a garden plan to get started again."
                          : stats.todayWater >= dailyGoal
                            ? "Chăm cây tốt lắm. Từng chút một cũng là tiến bộ!"
                            : `Complete ${dailyGoal - stats.todayWater} more to reach today’s goal.`}
                  </p>
                  {stats.ready && (
                    <Button
                      className="mt-3 w-full"
                      disabled={busy}
                      onClick={() => void harvest()}
                    >
                      <Trophy className="mr-2 h-4 w-4" />
                      Move to garden
                    </Button>
                  )}
                </>
              ) : (
                <div className="text-center">
                  <h2 className="text-lg font-semibold">
                    Trồng một điều dễ thương nhé?
                  </h2>
                  <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-muted-foreground">
                    Choose a plant or upload a photo. Each plan you complete here waters your plant.
                  </p>
                  <Button
                    className="mt-4"
                    disabled={busy || garden.isPending}
                    onClick={() => openPlant()}
                  >
                    <Sprout className="mr-2 h-4 w-4" />
                    {harvests.length ? "Grow a new plant" : "Grow your first plant"}
                  </Button>
                </div>
              )}
            </div>
          </section>
          <section
            aria-label="Personal plans for nbteaa"
            className="min-w-0 rounded-2xl border border-border/60 bg-card p-4 sm:p-5"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold">Plans for nbteaa</h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  Plan your day and care for your plant here.
                </p>
              </div>
              <Sticker name="workhard" size={48} tilt={-5} />
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <label className="min-w-0 flex-1 text-xs text-muted-foreground">
                Plan date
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
                Add plan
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
                  All dates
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
                  Hidden ({garden.tasks.filter((t) => t.deletedAt).length})
                </button>
              </div>
              <span className="text-muted-foreground" role="status">
                {garden.saving
                  ? "Saving…"
                  : `${visibleTasks.filter((t) => t.completedAt).length}/${visibleTasks.length} tasks completed`}
              </span>
            </div>
            {garden.isPending ? (
              <p role="status" className="py-6 text-sm text-muted-foreground">
                Loading personal plans…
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
                        aria-label={`Complete ${task.title}`}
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
                        {task.completedAt ? " · Completed" : ""}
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
                        aria-label={`Restore ${task.title}`}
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
                        aria-label={`Hide plan ${task.title}`}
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
                    ? "No hidden plans."
                    : "Add your first garden plan."}
                </p>
              </div>
            )}
            <p className="mt-4 rounded-xl bg-pastel-violet/20 p-3 text-xs leading-5 text-muted-foreground">
              These plans are saved separately in “For nbteaa”. Select a plan to edit its name, notes or date.
            </p>
          </section>
        </div>
        <p className="mt-5 rounded-2xl border border-border/60 bg-card p-4 text-xs leading-6 text-muted-foreground">
          <span className="font-medium text-foreground">
            Each completed plan earns 1 watering and {xpPerWater} XP.
          </span>{" "}
          Up to {cap} waterings per day. Complete {dailyGoal} {dailyGoal === 1 ? "plan" : "plans"} a day to keep your care streak. Only garden plans completed since planting count. Hiding or unchecking a plan recalculates progress. Miss a day and your plant loses moisture, but you keep your XP.
        </p>
        <section aria-label="Memory garden" className="mt-5">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <Sprout className="h-5 w-5 text-pastel-mint-fg" />
            Memory garden{" "}
            <span className="text-xs font-normal text-muted-foreground">
              {harvests.length} plants
            </span>
          </h2>
          {!harvests.length ? (
            <p className="mt-2 text-sm text-muted-foreground">
              Your fully grown plants will appear here.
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
                    label={`${p.name} fully grown`}
                  />
                  <div className="px-3 pb-4">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="break-words text-sm font-medium">
                        {p.name}
                      </h3>
                      <button
                        type="button"
                        disabled={busy}
                        aria-label={`Delete plant from memory garden ${p.name}`}
                        title="Delete plant from memory garden"
                        className="shrink-0 rounded-lg p-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                        onClick={() =>
                          setDeletingPlant({ source: "harvest", plant: p })
                        }
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {p.careDays} days of care · {p.xp ?? p.waterings * 20} XP
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Moved to garden {format(parseISO(p.harvestedAt), "d/M/yyyy")}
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
                    ? "Edit plant & photo"
                    : "Grow your own plant 🌱"}
                </DialogTitle>
                <DialogDescription>
                  Name your plant, choose an image and set its growth milestones.
                </DialogDescription>
              </DialogHeader>
              <label className="block text-sm">
                Plant name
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
                aria-label="Plant type"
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
                  Custom plants start with a seedling icon. Set a name and goal below, and add a photo if you like.
                </p>
              )}
              <div className="rounded-xl border border-dashed border-border p-3">
                <label className="block text-sm font-medium">
                  <span className="flex items-center gap-2">
                    <ImagePlus className="h-4 w-4" />
                    Your plant photo
                  </span>
                  <input
                    aria-label="Upload plant photo"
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
                  PNG, JPG or WebP up to 10 MB. Images are optimised before saving.
                </p>
                {photoBusy && (
                  <p
                    role="status"
                    className="mt-2 text-xs text-muted-foreground"
                  >
                    Processing image…
                  </p>
                )}
                {(imageDraft || imageId) && (
                  <>
                    <PlantArtwork
                      imageId={imageId}
                      imageData={imageDraft}
                      kind={kind}
                      label="Selected plant photo"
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
                      Remove photo and use illustration
                    </Button>
                  </>
                )}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="text-sm">
                  Days of care to maturity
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
                  Waterings to maturity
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
                  Cancel
                </Button>
                <Button type="submit" disabled={busy || !plantName.trim()}>
                  {busy ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <Sprout className="mr-2 h-4 w-4" />
                  )}
                  {plantMode === "edit" ? "Save plant" : "Plant seed"}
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
                <DialogTitle>Customise garden</DialogTitle>
                <DialogDescription>
                  Set a daily goal and choose your rewards.
                </DialogDescription>
              </DialogHeader>
              <div className="grid grid-cols-2 gap-3">
                <label className="text-sm">
                  Daily plan target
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
                  Maximum waterings per day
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
                XP per watering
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
                  The watering limit must be at least as high as the daily target.
                </p>
              )}
              <p className="text-xs leading-5 text-muted-foreground">
                Changing the target recalculates progress for your current plant. Plants in your memory garden keep their records.
              </p>
              <DialogFooter>
                <Button
                  type="button"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => setSettingsOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={busy || draftCap < draftGoal}>
                  Save settings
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
                  {editingTask ? "Edit personal plan" : "Add personal plan"}
                </DialogTitle>
                <DialogDescription>
                  This plan will be saved in “For nbteaa”.
                </DialogDescription>
              </DialogHeader>
              <label className="block text-sm">
                What would you like to do?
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
                Scheduled date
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
                Notes
                <textarea
                  className="mt-1 min-h-24 w-full rounded-lg border border-input bg-background p-3 text-sm"
                  maxLength={5000}
                  value={notes}
                  disabled={busy}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Add details…"
                />
              </label>
              <DialogFooter>
                <Button
                  type="button"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => setPlanOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={busy || !title.trim()}>
                  {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  {editingTask ? "Save plan" : "Add plan"}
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
                Delete plant{" "}
                {deletingPlant?.source === "harvest" ? "in memory garden" : "currently growing"}?
              </DialogTitle>
              <DialogDescription>
                Remove “{deletingPlant?.plant.name}” from the garden? Your plans and other plants will stay. You can undo this on the same page.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button
                variant="ghost"
                disabled={busy}
                onClick={() => setDeletingPlant(null)}
              >
                Cancel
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
                {busy ? "Deleting…" : "Delete plant"}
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
