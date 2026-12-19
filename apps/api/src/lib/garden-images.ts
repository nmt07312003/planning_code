import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve, join } from "node:path";
import { randomUUID } from "node:crypto";
import {
  ValidationError,
  NotFoundError,
  uuidSchema,
} from "@open-sunsama/utils";

export function validateGardenImage(imageData: string) {
  const match =
    /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(
      imageData
    );
  if (!match || imageData.length > 750000)
    throw new ValidationError(
      "Choose a PNG, JPG or WebP image under 500 KB after optimisation."
    );
  const mime = match[1]!,
    bytes = Buffer.from(match[2]!, "base64");
  if (bytes.length > 512000 || !bytes.length)
    throw new ValidationError("Plant image is too large.");
  const valid =
    mime === "image/png"
      ? bytes
          .subarray(0, 8)
          .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
      : mime === "image/jpeg"
        ? bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
        : bytes.toString("ascii", 0, 4) === "RIFF" &&
          bytes.toString("ascii", 8, 12) === "WEBP";
  if (!valid)
    throw new ValidationError(
      "This file is not a valid PNG, JPG or WebP image."
    );
  return imageData;
}
/** Photos live in the existing self-host volume and are read only with owner auth. */
export class GardenImageStore {
  constructor(
    private root = process.env.GARDEN_UPLOAD_DIR ||
      resolve(process.cwd(), "secrets/garden-images")
  ) {}
  private file(userId: string, id: string) {
    return join(
      this.root,
      uuidSchema.parse(userId),
      `${uuidSchema.parse(id)}.json`
    );
  }
  async save(userId: string, imageData: string) {
    validateGardenImage(imageData);
    const id = randomUUID();
    const file = this.file(userId, id);
    await mkdir(resolve(file, ".."), { recursive: true, mode: 0o700 });
    await writeFile(file, JSON.stringify({ imageData }), {
      flag: "wx",
      mode: 0o600,
    });
    return id;
  }
  async read(userId: string, id: string): Promise<string> {
    try {
      const data = JSON.parse(
        await readFile(this.file(userId, id), "utf8")
      ) as { imageData: string };
      return validateGardenImage(data.imageData);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT")
        throw new NotFoundError("Plant image", id);
      throw error;
    }
  }
}
