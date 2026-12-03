/** Resize the chosen photo locally; only the optimized raster is uploaded. */
export async function prepareGardenImage(file: File): Promise<string> {
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type))
    throw new Error("Chọn ảnh PNG, JPG hoặc WebP nhé.");
  if (file.size > 10 * 1024 * 1024)
    throw new Error("Chọn ảnh nhỏ hơn 10 MB nhé.");
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 768 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Trình duyệt chưa xử lý được ảnh.");
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const data = canvas.toDataURL("image/webp", 0.8);
    if (data.length > 680000)
      throw new Error("Ảnh vẫn hơi lớn, chọn ảnh nhỏ hơn nhé.");
    return data;
  } finally {
    bitmap.close();
  }
}
