export interface SavedTelegramMedia {
  chatId: number;
  userId: string;
  mediaGroupId?: string;
  galleryNumber: number;
  kind: "Photo" | "Video";
  fileName: string;
  source: "telegram_upload";
  caption?: string;
}

export interface TelegramAlbumBatcherOptions {
  debounceMs?: number;
  onFlush: (items: SavedTelegramMedia[]) => Promise<void> | void;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export function formatTelegramUploadSummary(
  items: SavedTelegramMedia[]
): string {
  const sorted = [...items].sort((a, b) => a.galleryNumber - b.galleryNumber);

  if (sorted.length === 1) {
    const item = sorted[0];
    return `Saved as <b>${item.kind} #${item.galleryNumber}</b> (<code>${escapeHtml(item.fileName)}</code>) in <b>Telegram Uploads</b>.\nI'm indexing it now — tell me by voice or text whenever you want to edit or post #${item.galleryNumber}!`;
  }

  const photos = sorted.filter((i) => i.kind === "Photo").length;
  const videos = sorted.filter((i) => i.kind === "Video").length;
  const breakdown: string[] = [];
  if (photos > 0) breakdown.push(`${photos} photo${photos === 1 ? "" : "s"}`);
  if (videos > 0) breakdown.push(`${videos} video${videos === 1 ? "" : "s"}`);

  const first = sorted[0].galleryNumber;
  const last = sorted[sorted.length - 1].galleryNumber;
  const isContiguous = last - first + 1 === sorted.length;
  const numberRange = isContiguous
    ? `#${first}–#${last}`
    : sorted.map((i) => `#${i.galleryNumber}`).join(", ");

  return `Saved <b>${sorted.length} Telegram Uploads</b> (<b>${numberRange}</b>: ${breakdown.join(", ")}).\nI'm indexing them now — ask me anytime to pick the best one, edit, or post!`;
}

export function createTelegramAlbumBatcher(
  options: TelegramAlbumBatcherOptions
) {
  const debounceMs = options.debounceMs ?? 1200;
  const pending = new Map<
    string,
    { items: SavedTelegramMedia[]; timer: ReturnType<typeof setTimeout> }
  >();

  return {
    async add(item: SavedTelegramMedia): Promise<void> {
      if (!item.mediaGroupId) {
        await options.onFlush([item]);
        return;
      }

      const key = `${item.chatId}:${item.mediaGroupId}`;
      const existing = pending.get(key);
      if (existing) {
        clearTimeout(existing.timer);
        existing.items.push(item);
      }

      const items = existing ? existing.items : [item];
      const timer = setTimeout(() => {
        const entry = pending.get(key);
        if (!entry) return;
        pending.delete(key);
        const sorted = [...entry.items].sort(
          (a, b) => a.galleryNumber - b.galleryNumber
        );
        void Promise.resolve(options.onFlush(sorted)).catch(() => {});
      }, debounceMs);

      pending.set(key, { items, timer });
    },
  };
}
