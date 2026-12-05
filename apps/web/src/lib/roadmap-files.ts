import type { RoadmapFile } from "@open-sunsama/types";
import { refreshAuthToken } from "./api";
import { optimizeUploadImage } from "./optimize-upload-image";

const base = import.meta.env.VITE_API_URL || "http://localhost:3001";
async function request(path: string, options: RequestInit = {}) {
  const send = () =>
    fetch(`${base}/roadmap-files${path}`, {
      ...options,
      headers: {
        ...options.headers,
        Authorization: `Bearer ${localStorage.getItem("open_sunsama_token") || ""}`,
      },
    });
  let response = await send();
  if (response.status === 401 && (await refreshAuthToken()))
    response = await send();
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(
      body.error?.message || "Không truy cập được tệp. Bạn thử lại nhé."
    );
  }
  return response;
}

export async function uploadRoadmapFile(file: File): Promise<RoadmapFile> {
  file = await optimizeUploadImage(file);
  if (!file.size || file.size > 10 * 1024 * 1024)
    throw new Error("Chọn tệp không rỗng, tối đa 10 MB.");
  const form = new FormData();
  form.append("file", file);
  return (await (await request("", { method: "POST", body: form })).json())
    .data;
}
export async function removeRoadmapFile(id: string) {
  await request(`/${encodeURIComponent(id)}`, { method: "DELETE" });
}
export async function downloadRoadmapFile(file: RoadmapFile) {
  const url = URL.createObjectURL(await getRoadmapFileBlob(file));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = file.filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
export async function getRoadmapFileBlob(
  file: Pick<RoadmapFile, "id">,
  signal?: AbortSignal
) {
  return (await request(`/${encodeURIComponent(file.id)}`, { signal })).blob();
}
export function privateRoadmapFileId(src: string): string | null {
  return /^\/roadmap-files\/([0-9a-f-]{36})$/i.exec(src)?.[1] ?? null;
}
