import { useSyncExternalStore } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { getDeletionQueue } from "@/lib/deferred-deletion";

export function usePendingDeletions() {
  const client = useQueryClient();
  const store = getDeletionQueue(client);
  const pending = useSyncExternalStore(store.subscribe, store.getSnapshot);
  return { store, pending };
}
