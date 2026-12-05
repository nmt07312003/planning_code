/** Marker stored in the existing attachment table for private local files. */
export function localAttachmentId(key: string): string | null {
  return /^local-roadmap:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.exec(key)?.[1] ?? null;
}
