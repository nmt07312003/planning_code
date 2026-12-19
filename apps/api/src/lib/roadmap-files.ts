import { mkdir, readFile, writeFile, unlink } from "node:fs/promises";
import { resolve, join } from "node:path";
import { randomUUID } from "node:crypto";
import {
  ValidationError,
  NotFoundError,
  uuidSchema,
} from "@open-sunsama/utils";
import {
  ALLOWED_ATTACHMENT_TYPES,
  MAX_ATTACHMENT_SIZE,
} from "../validation/uploads.js";
import type { RoadmapFile } from "@open-sunsama/types";

const EXTRA_TYPES = [
  "text/csv",
  "text/markdown",
  "application/zip",
  "application/x-zip-compressed",
  "application/json",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
];
const EXT_TYPES: Record<string, string> = {
  pdf: "application/pdf",
  txt: "text/plain",
  md: "text/markdown",
  csv: "text/csv",
  zip: "application/zip",
  json: "application/json",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};

export function validateRoadmapFile(
  filename: string,
  contentType: string,
  size: number
) {
  if (!Number.isInteger(size) || size < 1 || size > MAX_ATTACHMENT_SIZE)
    throw new ValidationError("Select a non-empty file up to 10 MB.");
  const name = filename
    .split(/[\\/]/)
    .pop()!
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim()
    .slice(0, 200);
  const mime =
    !contentType || contentType === "application/octet-stream"
      ? EXT_TYPES[name.split(".").pop()!.toLowerCase()]
      : contentType;
  if (
    !name ||
    !mime ||
    ![...ALLOWED_ATTACHMENT_TYPES, ...EXTRA_TYPES].includes(mime)
  )
    throw new ValidationError(
      "Select an image, PDF, Office document, text file, video or ZIP archive."
    );
  return { filename: name, contentType: mime, size };
}

/** Stored in the existing private self-host volume; never served as executable HTML. */
export class RoadmapFileStore {
  constructor(
    private root = process.env.ROADMAP_UPLOAD_DIR ||
      resolve(process.cwd(), "secrets/roadmap-files")
  ) {}
  private path(userId: string, id: string, extension: string) {
    return join(
      this.root,
      uuidSchema.parse(userId),
      `${uuidSchema.parse(id)}.${extension}`
    );
  }
  async save(
    userId: string,
    name: string,
    type: string,
    bytes: Buffer
  ): Promise<RoadmapFile> {
    const metadata = {
      id: randomUUID(),
      ...validateRoadmapFile(name, type, bytes.length),
    };
    const file = this.path(userId, metadata.id, "bin");
    await mkdir(resolve(file, ".."), { recursive: true, mode: 0o700 });
    await writeFile(file, bytes, { flag: "wx", mode: 0o600 });
    try {
      await writeFile(
        this.path(userId, metadata.id, "json"),
        JSON.stringify(metadata),
        { flag: "wx", mode: 0o600 }
      );
    } catch (error) {
      await unlink(file).catch(() => {});
      throw error;
    }
    return metadata;
  }
  async read(userId: string, id: string) {
    try {
      const metadata = JSON.parse(
        await readFile(this.path(userId, id, "json"), "utf8")
      ) as RoadmapFile;
      const bytes = await readFile(this.path(userId, id, "bin"));
      return { metadata, bytes };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT")
        throw new NotFoundError("Roadmap file", id);
      throw error;
    }
  }
  async remove(userId: string, id: string) {
    // Validate both paths before mutating; only this owner's two exact files.
    const metadata = this.path(userId, id, "json"),
      file = this.path(userId, id, "bin");
    for (const path of [metadata, file]) {
      try {
        await unlink(path);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      }
    }
  }
}
