import { useLayoutEffect, type RefObject } from "react";
import { useRouter, useRouterState } from "@tanstack/react-router";

const positions = new Map<string, { top: number; left: number }>();

/** Keep nested panels where the user left them when returning to a view. */
export function useViewScroll(
  id: string,
  ref: RefObject<HTMLDivElement | null>,
  radixViewport = false
) {
  const href = useRouterState({ select: (state) => state.location.href });
  const router = useRouter();
  const key = `${href}:${id}`;
  const hasSavedPosition = positions.has(key);
  useLayoutEffect(() => {
    const node = radixViewport
      ? ref.current?.querySelector<HTMLDivElement>(
          "[data-radix-scroll-area-viewport]"
        )
      : ref.current;
    if (!node) return;
    node.setAttribute("data-scroll-restoration-id", id);
    const saved = positions.get(key);
    const restore = () => {
      if (saved) {
        node.scrollTop = saved.top;
        node.scrollLeft = saved.left;
      }
    };
    restore();
    // Run after the router's generic restoration, which can otherwise match
    // the same DOM position on two different screens.
    const unsubscribe = router.subscribe("onRendered", (event) => {
      if (event.toLocation.href === href) restore();
    });
    const save = () => {
      positions.delete(key);
      positions.set(key, { top: node.scrollTop, left: node.scrollLeft });
      if (positions.size > 512)
        positions.delete(positions.keys().next().value!);
    };
    node.addEventListener("scroll", save, { passive: true });
    return () => {
      save();
      unsubscribe();
      node.removeEventListener("scroll", save);
    };
  }, [key, ref, radixViewport, router, href, id]);
  return hasSavedPosition;
}
