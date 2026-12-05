import { useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Loader2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  getDocument,
  GlobalWorkerOptions,
  type PDFDocumentProxy,
  type RenderTask,
} from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { Button } from "./button";

GlobalWorkerOptions.workerSrc = workerUrl;

export default function PdfPreview({ url }: { url: string }) {
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [error, setError] = useState("");
  const [rendering, setRendering] = useState(false);
  const [width, setWidth] = useState(600);
  const [text, setText] = useState("");
  const frame = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let active = true;
    const task = getDocument({ url });
    void task.promise
      .then((document) => {
        if (active) {
          setPdf(document);
          setPage(1);
        }
      })
      .catch(() => {
        if (active)
          setError("Chưa đọc được PDF này. Bạn có thể tải bản gốc về máy.");
      });
    return () => {
      active = false;
      void task.destroy().catch(() => {});
    };
  }, [url]);
  useEffect(() => {
    if (!frame.current) return;
    const observer = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width;
      if (w) setWidth(Math.max(180, w - 24));
    });
    observer.observe(frame.current);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!pdf || !canvas.current) return;
    let active = true;
    let renderTask: RenderTask | undefined;
    setRendering(true);
    setError("");
    void pdf
      .getPage(page)
      .then(async (current) => {
        if (!active || !canvas.current) return;
        const element = canvas.current;
        const context = element.getContext("2d");
        if (!context) throw new Error("Canvas unavailable");
        const viewport = current.getViewport({
          scale: (width / current.getViewport({ scale: 1 }).width) * zoom,
        });
        const density = Math.min(window.devicePixelRatio || 1, 2);
        element.width = Math.ceil(viewport.width * density);
        element.height = Math.ceil(viewport.height * density);
        element.style.width = `${viewport.width}px`;
        element.style.height = `${viewport.height}px`;
        renderTask = current.render({
          canvas: element,
          canvasContext: context,
          viewport,
          transform: [density, 0, 0, density, 0, 0],
        });
        await renderTask.promise;
        const content = await current.getTextContent();
        if (active) {
          setText(
            content.items
              .map((item) => ("str" in item ? item.str : ""))
              .join(" ")
          );
          setRendering(false);
        }
      })
      .catch((error) => {
        if (active && error.name !== "RenderingCancelledException") {
          setError(
            "Chưa hiện được trang này. Bạn thử chuyển trang hoặc tải bản gốc nhé."
          );
          setRendering(false);
        }
      });
    return () => {
      active = false;
      renderTask?.cancel();
    };
  }, [pdf, page, width, zoom]);
  return (
    <div className="flex h-full flex-col gap-2">
      <div className="flex shrink-0 flex-wrap items-center justify-center gap-2 rounded-xl border border-border bg-card p-2">
        <Button
          size="icon"
          variant="ghost"
          aria-label="Trang PDF trước"
          disabled={!pdf || page <= 1}
          onClick={() => setPage((n) => n - 1)}
        >
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <span className="text-sm tabular-nums">
          Trang {page} / {pdf?.numPages ?? "…"}
        </span>
        <Button
          size="icon"
          variant="ghost"
          aria-label="Trang PDF sau"
          disabled={!pdf || page >= pdf.numPages}
          onClick={() => setPage((n) => n + 1)}
        >
          <ChevronRight className="h-4 w-4" />
        </Button>
        <Button
          size="icon"
          variant="ghost"
          aria-label="Thu nhỏ PDF"
          disabled={zoom <= 0.5}
          onClick={() => setZoom((n) => Math.max(0.5, n - 0.25))}
        >
          <ZoomOut className="h-4 w-4" />
        </Button>
        <span className="text-xs tabular-nums">{Math.round(zoom * 100)}%</span>
        <Button
          size="icon"
          variant="ghost"
          aria-label="Phóng to PDF"
          disabled={zoom >= 2}
          onClick={() => setZoom((n) => Math.min(2, n + 0.25))}
        >
          <ZoomIn className="h-4 w-4" />
        </Button>
      </div>
      <div
        ref={frame}
        className="min-h-0 flex-1 overflow-auto rounded-xl bg-muted/40 p-2"
      >
        {error && (
          <p role="alert" className="rounded-lg bg-card p-4 text-sm">
            {error}
          </p>
        )}
        {(!pdf || rendering) && !error && (
          <p
            role="status"
            className="flex items-center justify-center gap-2 p-2 text-xs"
          >
            <Loader2 className="h-4 w-4 animate-spin" />
            Đang đọc PDF…
          </p>
        )}
        <canvas
          ref={canvas}
          role="img"
          aria-label={`Trang PDF ${page}`}
          className="mx-auto bg-white shadow-sm"
        />
        <p className="sr-only">{text}</p>
      </div>
    </div>
  );
}
