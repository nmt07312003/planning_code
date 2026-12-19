import { useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { RoadmapDetails, User } from "@open-sunsama/types";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "@/hooks/use-toast";
import { DEFAULT_PREFERENCES } from "@/lib/themes";
import { RoadmapDocuments } from "./roadmap-documents";

export function RoadmapDocumentsPanel({ boardId }: { boardId: string }) {
  const { user, updateUser } = useAuth();
  const client = useQueryClient();
  const busy = useRef(false);
  const details = user?.preferences?.roadmapDetails?.[boardId] ?? {
    notes: "",
    files: [],
  };
  return (
    <div className="shrink-0 px-4 py-3">
      <RoadmapDocuments
        key={boardId}
        details={details}
        onSave={async (transform) => {
          if (busy.current) return false;
          busy.current = true;
          try {
            const latest = client.getQueryData<User>(["auth", "me"]) ?? user;
            const preferences = {
              ...DEFAULT_PREFERENCES,
              ...latest?.preferences,
            };
            const items = preferences.roadmapDetails ?? {};
            const next: RoadmapDetails = transform(
              items[boardId] ?? { notes: "", files: [] }
            );
            if (next.files.length > 20)
              throw new Error("Each roadmap can have up to 20 files.");
            await updateUser({
              preferences: {
                ...preferences,
                roadmapDetails: { ...items, [boardId]: next },
              },
            });
            return true;
          } catch (error) {
            toast({
              variant: "destructive",
              title: "Unable to save roadmap files",
              description:
                error instanceof Error ? error.message : "Please try again.",
            });
            return false;
          } finally {
            busy.current = false;
          }
        }}
      />
    </div>
  );
}
