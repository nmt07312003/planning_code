import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { StreakGroup, User } from "@open-sunsama/types";
import { useAuth } from "@/hooks/useAuth";
import { DEFAULT_PREFERENCES } from "@/lib/themes";
import { toast } from "@/hooks/use-toast";

export function useStreakGroups() {
  const { user, updateUser } = useAuth();
  const client = useQueryClient();
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const groups = user?.preferences?.streakGroups ?? [];
  async function change(transform: (groups: StreakGroup[]) => StreakGroup[]) {
    if (busy.current) throw new Error("Saving group. Please wait.");
    busy.current = true;
    setSaving(true);
    try {
      const latest = client.getQueryData<User>(["auth", "me"]) ?? user;
      const preferences = { ...DEFAULT_PREFERENCES, ...latest?.preferences };
      await updateUser({
        preferences: {
          ...preferences,
          streakGroups: transform(preferences.streakGroups ?? []),
        },
      });
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Unable to save streak group",
        description:
          error instanceof Error ? error.message : "Please try again.",
      });
      throw error;
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }
  return {
    groups,
    saving,
    save: (group: StreakGroup) =>
      change((items) =>
        items.some((item) => item.id === group.id)
          ? items.map((item) => (item.id === group.id ? group : item))
          : [...items, group]
      ),
    remove: (id: string) =>
      change((items) => items.filter((item) => item.id !== id)),
    toggle: (id: string, enabled: boolean) =>
      change((items) =>
        items.map((item) => (item.id === id ? { ...item, enabled } : item))
      ),
  };
}
