import * as React from "react";
import {
  Bike,
  BookOpen,
  Brain,
  Briefcase,
  Cat,
  Cloud,
  Code,
  Coffee,
  Dumbbell,
  GraduationCap,
  Heart,
  House,
  Languages,
  Moon,
  Music,
  Network,
  PenTool,
  Phone,
  Rabbit,
  Plane,
  Server,
  ShoppingCart,
  Sparkles,
  Sprout,
  Terminal,
  Users,
  Utensils,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { StickerArt, type StickerName } from "@/components/stickers";

/** Icons offered for activities, keyed by the name stored in the library. */
export const ACTIVITY_ICONS: Record<
  string,
  { icon: LucideIcon; label: string }
> = {
  BookOpen: { icon: BookOpen, label: "Đọc sách" },
  GraduationCap: { icon: GraduationCap, label: "Học" },
  Brain: { icon: Brain, label: "Tư duy" },
  Languages: { icon: Languages, label: "Ngoại ngữ" },
  PenTool: { icon: PenTool, label: "Viết" },
  Code: { icon: Code, label: "Lập trình" },
  Terminal: { icon: Terminal, label: "Dòng lệnh" },
  Server: { icon: Server, label: "Máy chủ" },
  Network: { icon: Network, label: "Mạng" },
  Cloud: { icon: Cloud, label: "Đám mây" },
  Briefcase: { icon: Briefcase, label: "Công việc" },
  Users: { icon: Users, label: "Gặp gỡ" },
  Phone: { icon: Phone, label: "Gọi điện" },
  Dumbbell: { icon: Dumbbell, label: "Tập luyện" },
  Bike: { icon: Bike, label: "Đạp xe" },
  Heart: { icon: Heart, label: "Sức khỏe" },
  Utensils: { icon: Utensils, label: "Ăn uống" },
  Coffee: { icon: Coffee, label: "Cà phê" },
  Moon: { icon: Moon, label: "Ngủ nghỉ" },
  Music: { icon: Music, label: "Âm nhạc" },
  House: { icon: House, label: "Việc nhà" },
  ShoppingCart: { icon: ShoppingCart, label: "Mua sắm" },
  Plane: { icon: Plane, label: "Du lịch" },
  Sparkles: { icon: Sparkles, label: "Khác" },
  Rabbit: { icon: Rabbit, label: "Thỏ chăm chỉ" },
  Cat: { icon: Cat, label: "Mèo nhỏ" },
  Sprout: { icon: Sprout, label: "Mầm cây" },
};

const ACTIVITY_STICKERS: Partial<Record<string, StickerName>> = {
  BookOpen: "book",
  GraduationCap: "cap",
  Brain: "bulb",
  Languages: "notebook",
  PenTool: "pencil",
  Coffee: "mug",
  Cloud: "cloud",
  Sparkles: "star",
  Rabbit: "bunny",
  Cat: "cat",
  Sprout: "plant",
};

export const ACTIVITY_ICON_NAMES = Object.keys(ACTIVITY_ICONS);

/** The activity's icon in a soft chip tinted with its color. */
export function ActivityIcon({
  name,
  color,
  className,
  size = "md",
}: {
  name?: string | undefined;
  color?: string | undefined;
  className?: string;
  size?: "sm" | "md" | "lg";
}) {
  const Icon = (name && ACTIVITY_ICONS[name]?.icon) || Sparkles;
  const sticker = name ? ACTIVITY_STICKERS[name] : undefined;
  const c = color ?? "#6366F1";
  const box =
    size === "sm"
      ? "h-6 w-6 rounded-lg"
      : size === "lg"
        ? "h-11 w-11 rounded-2xl"
        : "h-8 w-8 rounded-xl";
  const glyph =
    size === "sm" ? "h-3 w-3" : size === "lg" ? "h-5 w-5" : "h-4 w-4";
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex shrink-0 items-center justify-center border border-white/40 dark:border-white/10",
        box,
        className
      )}
      style={{
        backgroundColor: `color-mix(in srgb, ${c} 22%, transparent)`,
        color: c,
      }}
    >
      {sticker ? (
        <StickerArt
          name={sticker}
          size={size === "sm" ? 24 : size === "lg" ? 42 : 30}
        />
      ) : (
        <Icon
          className={glyph}
          strokeWidth={2.2}
          fill="currentColor"
          fillOpacity={0.08}
        />
      )}
    </span>
  );
}

/** Grid of icons to choose from. */
export function ActivityIconPicker({
  value,
  color,
  onChange,
}: {
  value?: string | undefined;
  color?: string | undefined;
  onChange: (name: string) => void;
}) {
  return (
    <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-9">
      {ACTIVITY_ICON_NAMES.map((name) => {
        const { label } = ACTIVITY_ICONS[name]!;
        const active = value === name;
        return (
          <button
            key={name}
            type="button"
            title={label}
            aria-label={label}
            aria-pressed={active}
            onClick={() => onChange(name)}
            className={cn(
              "flex h-10 w-10 items-center justify-center rounded-xl border transition-colors hover:-rotate-3 motion-reduce:transform-none",
              active
                ? "border-transparent"
                : "border-border text-muted-foreground hover:text-foreground"
            )}
            style={
              active
                ? {
                    backgroundColor: `color-mix(in srgb, ${color ?? "#6366F1"} 25%, transparent)`,
                    color: color ?? "#6366F1",
                  }
                : undefined
            }
          >
            <ActivityIcon name={name} color={active ? color : undefined} />
          </button>
        );
      })}
    </div>
  );
}
