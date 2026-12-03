import { useEffect, useState } from "react";
import { getRoadmapFileBlob, privateRoadmapFileId } from "@/lib/roadmap-files";
import { resolveUploadUrl } from "@/lib/utils";

export function usePrivateAttachmentUrl(src: string, enabled = true) {
  const id = privateRoadmapFileId(src || "");
  const [result, setResult] = useState<{
    source: string;
    url: string | null;
    error: boolean;
  }>({ source: src, url: null, error: false });
  useEffect(() => {
    if (!id || !enabled) return;
    let active = true,
      url: string | undefined;
    void getRoadmapFileBlob({ id })
      .then((blob) => {
        if (!active) return;
        url = URL.createObjectURL(blob);
        setResult({ source: src, url, error: false });
      })
      .catch(() => {
        if (active) setResult({ source: src, url: null, error: true });
      });
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [id, src, enabled]);
  return id
    ? enabled && result.source === src
      ? result
      : { url: null, error: false }
    : { url: resolveUploadUrl(src) ?? src, error: false };
}
