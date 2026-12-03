/**
 * Cute study stickers: original inline SVGs in soft pastel colors with a
 * white sticker outline. Purely decorative (aria-hidden) and switchable in
 * Cài đặt > Giao diện ("Hiện sticker trang trí", stored in localStorage).
 */
import * as React from "react";
import { cn } from "@/lib/utils";

const INK = "#3F3A5A";
const BLUSH = "#FDA4AF";
const OUTLINE = {
  stroke: "#fff",
  strokeWidth: 5,
  strokeLinejoin: "round" as const,
  paintOrder: "stroke" as const,
};

/** Two eyes, a smile and rosy cheeks centred on (cx, cy). */
function Face({ cx, cy, s = 1 }: { cx: number; cy: number; s?: number }) {
  return (
    <g>
      <circle cx={cx - 6 * s} cy={cy} r={1.8 * s} fill={INK} />
      <circle cx={cx + 6 * s} cy={cy} r={1.8 * s} fill={INK} />
      <circle cx={cx - 5.5 * s} cy={cy - 0.6 * s} r={0.6 * s} fill="#fff" />
      <circle cx={cx + 6.5 * s} cy={cy - 0.6 * s} r={0.6 * s} fill="#fff" />
      <path
        d={`M${cx - 3 * s} ${cy + 3.5 * s} q${3 * s} ${3 * s} ${6 * s} 0`}
        stroke={INK}
        strokeWidth={1.6 * s}
        strokeLinecap="round"
        fill="none"
      />
      <ellipse
        cx={cx - 10 * s}
        cy={cy + 3.5 * s}
        rx={3.3 * s}
        ry={1.9 * s}
        fill={BLUSH}
        opacity={0.7}
      />
      <ellipse
        cx={cx + 10 * s}
        cy={cy + 3.5 * s}
        rx={3.3 * s}
        ry={1.9 * s}
        fill={BLUSH}
        opacity={0.7}
      />
    </g>
  );
}

const Book = () => (
  <>
    <path
      d="M10 16 Q32 10 32 16 V52 Q32 46 10 50 Z"
      fill="#A5B4FC"
      {...OUTLINE}
    />
    <path
      d="M54 16 Q32 10 32 16 V52 Q32 46 54 50 Z"
      fill="#C7D2FE"
      {...OUTLINE}
    />
    <path d="M32 16 V52" stroke="#818CF8" strokeWidth={1.5} />
    <Face cx={32} cy={32} s={0.9} />
  </>
);

const Pencil = () => (
  <g transform="rotate(-35 32 32)">
    <rect
      x={24}
      y={6}
      width={16}
      height={38}
      rx={4}
      fill="#FDE68A"
      {...OUTLINE}
    />
    <rect x={24} y={6} width={16} height={7} rx={3} fill="#FDA4AF" />
    <path d="M24 44 L32 58 L40 44 Z" fill="#FED7AA" {...OUTLINE} />
    <path d="M30 54 L32 58 L34 54 Z" fill={INK} />
    <Face cx={32} cy={28} s={0.7} />
  </g>
);

const Mug = () => (
  <>
    <path
      d="M44 26 h5 a7 7 0 0 1 0 14 h-5"
      fill="none"
      stroke="#fff"
      strokeWidth={9}
      strokeLinecap="round"
    />
    <path
      d="M44 26 h5 a7 7 0 0 1 0 14 h-5"
      fill="none"
      stroke="#F9A8D4"
      strokeWidth={4}
      strokeLinecap="round"
    />
    <rect
      x={12}
      y={20}
      width={34}
      height={34}
      rx={9}
      fill="#FBCFE8"
      {...OUTLINE}
    />
    <path
      d="M22 8 q3 4 0 8 M30 6 q3 4 0 8"
      stroke="#C4B5FD"
      strokeWidth={2.2}
      strokeLinecap="round"
      fill="none"
    />
    <Face cx={29} cy={36} s={0.9} />
  </>
);

const Star = () => (
  <>
    <path
      d="M32 6 L39.5 22.5 L57 24.5 L44 36.5 L47.5 54 L32 45 L16.5 54 L20 36.5 L7 24.5 L24.5 22.5 Z"
      fill="#FDE047"
      {...OUTLINE}
    />
    <Face cx={32} cy={32} s={0.85} />
  </>
);

const Notebook = () => (
  <>
    <rect
      x={14}
      y={8}
      width={38}
      height={48}
      rx={6}
      fill="#BBF7D0"
      {...OUTLINE}
    />
    {[16, 26, 36, 46].map((y) => (
      <circle
        key={y}
        cx={14}
        cy={y}
        r={2.4}
        fill="#fff"
        stroke="#86EFAC"
        strokeWidth={1.2}
      />
    ))}
    <path
      d="M33 38 C27 33 25 29 28 26 C30.5 23.5 33 25 33 27 C33 25 35.5 23.5 38 26 C41 29 39 33 33 38 Z"
      fill="#FB7185"
    />
    <Face cx={33} cy={47} s={0.6} />
  </>
);

const AlarmClock = () => (
  <>
    <circle cx={18} cy={14} r={6} fill="#FBCFE8" {...OUTLINE} />
    <circle cx={46} cy={14} r={6} fill="#FBCFE8" {...OUTLINE} />
    <circle cx={32} cy={35} r={21} fill="#BAE6FD" {...OUTLINE} />
    <circle cx={32} cy={35} r={15} fill="#F0F9FF" />
    <path
      d="M32 26 V35 L38 38"
      stroke={INK}
      strokeWidth={2}
      strokeLinecap="round"
      fill="none"
    />
    <Face cx={32} cy={43} s={0.55} />
  </>
);

const GradCap = () => (
  <>
    <path d="M18 30 V42 Q32 52 46 42 V30 Z" fill="#A78BFA" {...OUTLINE} />
    <path d="M4 26 L32 14 L60 26 L32 38 Z" fill="#C4B5FD" {...OUTLINE} />
    <path
      d="M52 29 V44"
      stroke="#FDE047"
      strokeWidth={2.2}
      strokeLinecap="round"
    />
    <circle cx={52} cy={46} r={3} fill="#FDE047" />
    <Face cx={32} cy={43} s={0.6} />
  </>
);

const Lightbulb = () => (
  <>
    <path
      d="M32 6 C20 6 13 15 13 25 C13 33 18 37 22 42 V46 H42 V42 C46 37 51 33 51 25 C51 15 44 6 32 6 Z"
      fill="#FEF08A"
      {...OUTLINE}
    />
    <rect
      x={23}
      y={46}
      width={18}
      height={10}
      rx={3}
      fill="#CBD5E1"
      {...OUTLINE}
    />
    <path
      d="M6 14 l4 3 M58 14 l-4 3 M32 0.5 v3"
      stroke="#FCD34D"
      strokeWidth={2}
      strokeLinecap="round"
    />
    <Face cx={32} cy={27} s={0.85} />
  </>
);

const Bunny = () => (
  <>
    <rect
      x={17}
      y={3}
      width={12}
      height={32}
      rx={6}
      fill="#F5F0FF"
      {...OUTLINE}
    />
    <rect
      x={35}
      y={5}
      width={12}
      height={30}
      rx={6}
      fill="#F5F0FF"
      {...OUTLINE}
    />
    <rect x={21} y={8} width={4} height={18} rx={2} fill="#FBCFE8" />
    <rect x={39} y={10} width={4} height={16} rx={2} fill="#FBCFE8" />
    <rect
      x={12}
      y={24}
      width={40}
      height={30}
      rx={15}
      fill="#F5F0FF"
      {...OUTLINE}
    />
    <Face cx={32} cy={36} s={0.85} />
    <rect
      x={25}
      y={46}
      width={24}
      height={15}
      rx={4}
      fill="#C4B5FD"
      {...OUTLINE}
    />
    <path
      d="M30 48 V58 M34 51 h10 M34 55 h7"
      stroke="#A78BFA"
      strokeWidth={1.5}
      strokeLinecap="round"
    />
    <ellipse cx={24} cy={51} rx={5} ry={4} fill="#F5F0FF" />
    <ellipse cx={50} cy={51} rx={4} ry={4} fill="#F5F0FF" />
  </>
);

const Cat = () => (
  <>
    <path
      d="M13 29 L12 10 Q12 7 16 10 L27 19 Q33 17 39 19 L51 10 Q55 7 54 12 L52 31 V42 Q52 56 32 56 Q12 56 12 42 Z"
      fill="#FED7E2"
      {...OUTLINE}
    />
    <path d="M17 16 L18 26 L25 22 M49 16 L48 26 L41 22" fill="#FDA4AF" />
    <Face cx={32} cy={36} s={1} />
    <path
      d="M29 42 Q32 46 35 42 M8 36 l9 2 M8 43 l8 -1 M47 38 l9 -2 M48 42 l8 1"
      fill="none"
      stroke={INK}
      strokeWidth={1.2}
      strokeLinecap="round"
    />
    <path d="M30 40 L34 40 L32 42 Z" fill="#F472B6" />
    <path
      d="M30 20 l2 5 2 -5"
      fill="none"
      stroke="#F9A8D4"
      strokeWidth={2}
      strokeLinecap="round"
    />
  </>
);

const HappyCloud = () => (
  <>
    <path
      d="M15 48 C1 47 2 28 16 27 C15 9 40 7 45 24 C60 18 68 44 52 48 Z"
      fill="#DDEEFF"
      {...OUTLINE}
    />
    <path
      d="M18 25 Q20 17 28 17"
      stroke="#fff"
      strokeWidth={3}
      strokeLinecap="round"
      fill="none"
    />
    <Face cx={33} cy={35} s={0.95} />
    <path
      d="M51 6 l2.5 5.5 6 .5 -4.5 4 1.5 6 -5.5 -3 -5 3 1 -6 -4 -4 6 -.5 Z"
      fill="#FDE68A"
      {...OUTLINE}
    />
  </>
);

const Plant = () => (
  <>
    <path
      d="M32 40 V23"
      stroke="#6DBA9C"
      strokeWidth={3}
      strokeLinecap="round"
    />
    <path d="M32 28 Q10 29 12 10 Q32 9 32 28 Z" fill="#BBF7D0" {...OUTLINE} />
    <path d="M32 23 Q31 5 52 6 Q53 25 32 23 Z" fill="#A7E3CD" {...OUTLINE} />
    <path
      d="M17 33 H47 L43 54 Q42 58 37 58 H27 Q22 58 21 54 Z"
      fill="#FBD5BC"
      {...OUTLINE}
    />
    <rect
      x={15}
      y={31}
      width={34}
      height={8}
      rx={4}
      fill="#F9C5AA"
      {...OUTLINE}
    />
    <Face cx={32} cy={46} s={0.65} />
    <path
      d="M45 16 l-10 7 M19 18 l9 9"
      stroke="#76BF9F"
      strokeWidth={1.3}
      strokeLinecap="round"
    />
  </>
);

const WorkHard = () => (
  <>
    <rect
      x={17}
      y={2}
      width={11}
      height={27}
      rx={5.5}
      fill="#EDE5FF"
      {...OUTLINE}
    />
    <rect
      x={35}
      y={3}
      width={11}
      height={26}
      rx={5.5}
      fill="#EDE5FF"
      {...OUTLINE}
    />
    <path
      d="M22.5 7 v13 M40.5 8 v12"
      stroke="#F9A8D4"
      strokeWidth={3}
      strokeLinecap="round"
    />
    <rect
      x={12}
      y={20}
      width={40}
      height={29}
      rx={13}
      fill="#EDE5FF"
      {...OUTLINE}
    />
    <path d="M13 26 Q32 20 51 26 V30 Q32 26 13 30 Z" fill="#FDA4AF" />
    <path d="M49 26 l10 -3 -4 7 5 4 -11 -4" fill="#FDA4AF" {...OUTLINE} />
    <path d="M29 25 h6" stroke="#fff" strokeWidth={2} strokeLinecap="round" />
    <Face cx={32} cy={35} s={0.8} />
    <path
      d="M24 31 l4 1 M36 32 l4 -1"
      stroke={INK}
      strokeWidth={1.5}
      strokeLinecap="round"
    />
    <path d="M10 28 Q3 36 10 36 Q17 36 10 28 Z" fill="#7DD3FC" {...OUTLINE} />
    <rect
      x={11}
      y={44}
      width={42}
      height={17}
      rx={4}
      fill="#B8AAF5"
      {...OUTLINE}
    />
    <path
      d="M6 61 h52"
      stroke="#D8CFFF"
      strokeWidth={3}
      strokeLinecap="round"
    />
    <path
      d="M32 47 l2 4 4 .5 -3 3 1 4 -4 -2 -4 2 1 -4 -3 -3 4 -.5 Z"
      fill="#FEF3AC"
    />
    <ellipse cx={14} cy={45} rx={5} ry={3.5} fill="#F5F0FF" />
    <ellipse cx={50} cy={45} rx={5} ry={3.5} fill="#F5F0FF" />
    <path
      d="M7 41 l-3 -3 M57 41 l3 -3"
      stroke="#F9C5AA"
      strokeWidth={2}
      strokeLinecap="round"
    />
  </>
);

export const STICKERS = {
  book: Book,
  pencil: Pencil,
  mug: Mug,
  star: Star,
  notebook: Notebook,
  alarm: AlarmClock,
  cap: GradCap,
  bulb: Lightbulb,
  bunny: Bunny,
  cat: Cat,
  cloud: HappyCloud,
  plant: Plant,
  workhard: WorkHard,
} as const;

export type StickerName = keyof typeof STICKERS;

const STORAGE_KEY = "life_planner_show_stickers";
const listeners = new Set<() => void>();

function readEnabled(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) !== "0";
  } catch {
    return true;
  }
}

/** Whether decorative stickers are shown (default on), shared across the app. */
export function useStickersEnabled(): [boolean, (on: boolean) => void] {
  const enabled = React.useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    readEnabled,
    () => true
  );
  const set = React.useCallback((on: boolean) => {
    try {
      localStorage.setItem(STORAGE_KEY, on ? "1" : "0");
    } catch {
      // ignore storage errors; the toggle just won't persist
    }
    listeners.forEach((l) => l());
  }, []);
  return [enabled, set];
}

/** Shared artwork for functional icons; these stay visible when decorations are hidden. */
export function StickerArt({
  name,
  size = 40,
  className,
  tilt = 0,
}: {
  name: StickerName;
  size?: number;
  className?: string;
  /** Rotation in degrees, for a hand-placed look. */
  tilt?: number;
}) {
  const Art = STICKERS[name];
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="-2 -2 68 68"
      width={size}
      height={size}
      className={cn(
        "pointer-events-none shrink-0 select-none drop-shadow-[0_2px_3px_rgba(30,20,60,0.18)]",
        className
      )}
      style={tilt ? { transform: `rotate(${tilt}deg)` } : undefined}
    >
      <Art />
    </svg>
  );
}

export function Sticker(props: React.ComponentProps<typeof StickerArt>) {
  const [enabled] = useStickersEnabled();
  return enabled ? <StickerArt {...props} /> : null;
}

const WEEKDAY_STICKERS: StickerName[] = [
  "cloud",
  "bunny",
  "book",
  "cat",
  "plant",
  "mug",
  "star",
];

/** A different sticker for each day of the week (Sunday = 0). */
export function stickerForDate(date: Date): StickerName {
  return WEEKDAY_STICKERS[date.getDay()]!;
}
