import * as React from "react";
import { Monitor, Sun, Moon, Check } from "lucide-react";
import { useTheme } from "@/hooks/useTheme";
import { COLOR_THEMES, FONT_OPTIONS, type ThemeMode } from "@/lib/themes";
import { cn } from "@/lib/utils";
import { Label, Switch } from "@/components/ui";
import { Sticker, useStickersEnabled } from "@/components/stickers";

const THEME_MODES: { id: ThemeMode; label: string; icon: React.ElementType }[] =
  [
    { id: "system", label: "Hệ thống", icon: Monitor },
    { id: "light", label: "Sáng", icon: Sun },
    { id: "dark", label: "Tối", icon: Moon },
  ];

export function AppearanceSettings() {
  const {
    themeMode,
    colorTheme,
    fontFamily,
    setThemeMode,
    setColorTheme,
    setFontFamily,
    resolvedTheme,
  } = useTheme();
  const [stickersOn, setStickersOn] = useStickersEnabled();

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <h2 className="text-lg font-semibold">Giao diện</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Tùy chỉnh giao diện không gian làm việc
        </p>
      </div>

      {/* Decorative stickers */}
      <div className="flex items-center justify-between gap-4 rounded-xl border border-border/60 p-4">
        <div className="flex items-center gap-3">
          <Sticker name="bunny" size={42} />
          <div>
            <Label htmlFor="show-stickers" className="text-sm font-medium">
              Hiện sticker trang trí
            </Label>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Sticker học tập ở tiêu đề, trạng thái trống và watermark nhỏ dưới
              trang.
            </p>
          </div>
        </div>
        <Switch
          id="show-stickers"
          checked={stickersOn}
          onCheckedChange={setStickersOn}
        />
      </div>

      {/* Theme Mode - Segmented Control */}
      <div className="space-y-3">
        <Label className="text-sm font-medium">Chủ đề</Label>
        <div className="inline-flex items-center rounded-lg border border-border bg-muted/30 p-1">
          {THEME_MODES.map((mode) => {
            const Icon = mode.icon;
            const isActive = themeMode === mode.id;
            return (
              <button
                key={mode.id}
                onClick={() => setThemeMode(mode.id)}
                className={cn(
                  "inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-all",
                  isActive
                    ? "bg-background text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Icon className="h-4 w-4" />
                <span className="hidden sm:inline">{mode.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Color Themes - Grid Picker */}
      <div className="space-y-3">
        <Label className="text-sm font-medium">Màu nhấn</Label>
        <div className="grid grid-cols-4 gap-3">
          {COLOR_THEMES.map((theme) => {
            const isActive = colorTheme === theme.id;
            const previewColor =
              resolvedTheme === "dark"
                ? theme.preview.dark
                : theme.preview.light;

            return (
              <button
                key={theme.id}
                onClick={() => setColorTheme(theme.id)}
                className={cn(
                  "group relative flex flex-col items-center gap-2 rounded-lg border p-3 transition-all",
                  isActive
                    ? "border-primary bg-primary/5"
                    : "border-border/50 hover:border-border hover:bg-accent/30"
                )}
              >
                {/* Color preview circle */}
                <div
                  className={cn(
                    "h-8 w-8 rounded-full transition-all",
                    isActive && "ring-2 ring-offset-2 ring-offset-background"
                  )}
                  style={{
                    backgroundColor: previewColor,
                    ...(isActive &&
                      ({
                        "--tw-ring-color": previewColor,
                      } as React.CSSProperties)),
                  }}
                >
                  {isActive && (
                    <div className="flex h-full items-center justify-center">
                      <Check className="h-4 w-4 text-white drop-shadow-xs" />
                    </div>
                  )}
                </div>
                {/* Theme name */}
                <span
                  className={cn(
                    "text-xs font-medium",
                    isActive ? "text-foreground" : "text-muted-foreground"
                  )}
                >
                  {theme.name}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Font Family */}
      <div className="space-y-3">
        <Label className="text-sm font-medium">Phông chữ</Label>
        <div className="space-y-2">
          {FONT_OPTIONS.map((font) => {
            const isActive = fontFamily === font.id;

            return (
              <button
                key={font.id}
                onClick={() => setFontFamily(font.id)}
                className={cn(
                  "flex w-full items-center justify-between rounded-lg border px-4 py-3 text-left transition-all",
                  isActive
                    ? "border-primary bg-primary/5"
                    : "border-border/50 hover:border-border hover:bg-accent/30"
                )}
              >
                <div>
                  <p
                    className="text-sm font-medium"
                    style={{ fontFamily: font.fontFamily }}
                  >
                    {font.name}
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {font.description}
                  </p>
                </div>
                {isActive && <Check className="h-4 w-4 text-primary" />}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default AppearanceSettings;
