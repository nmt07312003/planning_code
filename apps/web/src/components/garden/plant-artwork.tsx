import { useQuery } from "@tanstack/react-query";
import type { GardenPlantKind } from "@open-sunsama/types";
import { getApiClient } from "@/lib/api";
import { useAuth } from "@/hooks/useAuth";
import { PlantScene } from "./plant-scene";
import { TreeDeciduous } from "lucide-react";
export function PlantArtwork({
  imageId,
  imageData,
  ...scene
}: {
  imageId?: string | null;
  imageData?: string | null;
  kind?: GardenPlantKind;
  progress?: number;
  moisture?: number;
  label: string;
}) {
  const { user } = useAuth();
  const photo = useQuery({
    queryKey: ["garden-image", user?.id, imageId],
    enabled: !!imageId && !imageData,
    queryFn: async () => {
      const r = await getApiClient().get<{
        success: boolean;
        data: { imageData: string };
      }>(`garden/images/${imageId}`);
      return r.data.imageData;
    },
    staleTime: Infinity,
  });
  const source = imageData ?? photo.data;
  return (
    <div>
      {source ? (
        <div className="px-4 py-5">
          <img
            src={source}
            alt={scene.label}
            className="mx-auto h-56 w-full rounded-2xl object-contain sm:h-72"
          />
        </div>
      ) : scene.kind === "custom" ? (
        <div className="flex min-h-36 items-center justify-center py-6">
          <MiniPlantIcon label={scene.label} />
        </div>
      ) : (
        <PlantScene {...scene} />
      )}
      {photo.isError && !imageData && (
        <p className="pb-2 text-center text-xs text-muted-foreground">
          Unable to load image.{" "}
          <button
            type="button"
            className="text-primary underline"
            onClick={() => void photo.refetch()}
          >
            Try again
          </button>
        </p>
      )}
    </div>
  );
}

export function MiniPlantIcon({ label }: { label?: string }) {
  return (
    <span
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-pastel-mint text-pastel-mint-fg"
    >
      <TreeDeciduous
        className="h-7 w-7"
        strokeWidth={1.8}
        fill="currentColor"
        fillOpacity={0.12}
      />
    </span>
  );
}
