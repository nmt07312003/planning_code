import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { PersonalGarden, User } from "@open-sunsama/types";
import { useAuth } from "./useAuth";
import { DEFAULT_PREFERENCES } from "@/lib/themes";
import { normalizeGarden } from "@/lib/personal-garden";
import { toast } from "./use-toast";
export function usePersonalGarden() {
  const { user, updateUser, isLoading } = useAuth();
  const qc = useQueryClient();
  const [now, setNow] = React.useState(() => new Date());
  const [saving, setSaving] = React.useState(false);
  const busy = React.useRef(false);
  const garden = React.useMemo(
    () => normalizeGarden(user?.preferences?.personalGarden),
    [user?.preferences?.personalGarden]
  );
  React.useEffect(() => {
    const refresh = () => setNow(new Date());
    const interval = window.setInterval(refresh, 30000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  React.useEffect(() => setNow(new Date()), [garden.tasks]);
  const save = async (
    transform: (current: PersonalGarden) => PersonalGarden
  ) => {
    if (busy.current) return false;
    busy.current = true;
    setSaving(true);
    try {
      const fresh = qc.getQueryData<User | null>(["auth", "me"]) ?? user;
      if (!fresh) throw new Error("Chưa tải được tài khoản.");
      const preferences = { ...DEFAULT_PREFERENCES, ...fresh.preferences };
      await updateUser({
        preferences: {
          ...preferences,
          personalGarden: transform(
            normalizeGarden(preferences.personalGarden)
          ),
        },
      });
      setNow(new Date());
      return true;
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Chưa lưu được khu vườn",
        description: error instanceof Error ? error.message : "Thử lại nhé.",
      });
      return false;
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };
  return {
    garden,
    save,
    saving,
    now,
    timeZone:
      user?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
    tasks: garden.tasks ?? [],
    isPending: isLoading,
  };
}
