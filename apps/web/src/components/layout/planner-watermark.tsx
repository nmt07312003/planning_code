import { StickerArt, useStickersEnabled } from "@/components/stickers";

/** A reserved footer keeps the decorative signature clear of task controls. */
export function PlannerWatermark() {
  const [enabled] = useStickersEnabled();
  if (!enabled) return null;
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none flex h-8 shrink-0 select-none items-center justify-end gap-2 overflow-hidden bg-canvas px-4 sm:px-6"
    >
      <div className="relative h-7 w-12 shrink-0 opacity-80">
        <StickerArt
          name="cloud"
          size={20}
          tilt={-9}
          className="absolute left-0 top-0"
        />
        <StickerArt
          name="star"
          size={12}
          tilt={12}
          className="absolute bottom-0 left-2"
        />
        <StickerArt
          name="bunny"
          size={28}
          tilt={6}
          className="absolute bottom-0 right-0"
        />
      </div>
      <div className="text-right text-[10px] leading-3 text-muted-foreground/70">
        <div className="font-semibold tracking-wide">Life Planner</div>
        <div>từng chút một, mỗi ngày</div>
      </div>
    </div>
  );
}
