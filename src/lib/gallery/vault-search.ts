import type { MediaItem, SocialPlatform } from "@/types/database";

export interface VaultSearchOptions {
  query?: string;
  mediaType?: "all" | "video" | "image" | string;
  source?:
    | "all"
    | "phone_gallery"
    | "telegram_upload"
    | "google_photos"
    | "google_drive"
    | "telegram_vault"
    | string;
  onlyUnposted?: boolean;
  platform?: string | null;
  minScore?: number | null;
  sortBy?: "newest" | "oldest" | "best_score" | string;
  dateFrom?: string | null;
  dateTo?: string | null;
  limit?: number;
  timezone: string;
}

export interface VaultSearchResultItem {
  gallery_number: number;
  file_name: string;
  date_local: string;
  created_at: string;
  source: MediaItem["source"];
  mime_type: string;
  ai_summary: string | null;
  ai_tags: string[];
  ai_mood: string | null;
  ai_quality_score: number | null;
  best_platforms: SocialPlatform[];
  aspect_ratio: string | null;
  posted_platforms: SocialPlatform[];
}

export interface VaultSearchResult {
  total_active_in_gallery: number;
  source_filter: string;
  unindexed_count: number;
  telegram_upload_count: number;
  matched_count: number;
  items: VaultSearchResultItem[];
  hint?: string;
}

export function formatLocalDateKey(
  isoDate: string,
  timezone: string
): {
  dateKey: string;
  localDateTime: string;
} {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return { dateKey: isoDate.slice(0, 10), localDateTime: isoDate };
  }
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(date);
    const get = (t: string) => parts.find((p) => p.type === t)?.value || "00";
    const dateKey = `${get("year")}-${get("month")}-${get("day")}`;
    return {
      dateKey,
      localDateTime: `${dateKey} ${get("hour")}:${get("minute")}`,
    };
  } catch {
    return {
      dateKey: date.toISOString().slice(0, 10),
      localDateTime: date.toISOString(),
    };
  }
}

export function searchMediaVault(
  rawItems: MediaItem[],
  opts: VaultSearchOptions
): VaultSearchResult {
  const query = String(opts.query || "").trim().toLowerCase();
  const mediaType = String(opts.mediaType || "all");
  const sourceFilter = String(opts.source || "all");
  const onlyUnposted = Boolean(opts.onlyUnposted);
  const platform = opts.platform ? String(opts.platform) : null;
  const minScore = typeof opts.minScore === "number" ? opts.minScore : null;
  const sortBy = String(opts.sortBy || "newest");
  const dateFrom =
    typeof opts.dateFrom === "string" && /^\d{4}-\d{2}-\d{2}/.test(opts.dateFrom.trim())
      ? opts.dateFrom.trim().slice(0, 10)
      : null;
  const dateTo =
    typeof opts.dateTo === "string" && /^\d{4}-\d{2}-\d{2}/.test(opts.dateTo.trim())
      ? opts.dateTo.trim().slice(0, 10)
      : null;
  const limit =
    typeof opts.limit === "number" ? Math.max(1, Math.min(25, opts.limit)) : 10;

  const allActive = rawItems
    .filter((item) => !item.is_archived)
    .sort((a, b) => b.gallery_number - a.gallery_number);

  const sourceScoped =
    sourceFilter !== "all"
      ? allActive.filter((item) => item.source === sourceFilter)
      : allActive;

  const unindexedCount = sourceScoped.filter((i) => !i.ai_summary).length;
  const telegramUploadCount = allActive.filter(
    (i) => i.source === "telegram_upload"
  ).length;

  const terms = query
    .split(/\s+/)
    .map((t) => t.trim())
    .filter(Boolean);

  let matched = sourceScoped.filter((item) => {
    if (mediaType === "video" && !item.mime_type.startsWith("video/")) {
      return false;
    }
    if (mediaType === "image" && !item.mime_type.startsWith("image/")) {
      return false;
    }
    if (onlyUnposted && (item.posted_platforms || []).length > 0) {
      return false;
    }
    if (
      platform &&
      !(item.best_platforms || []).includes(platform as SocialPlatform)
    ) {
      return false;
    }
    if (minScore !== null && (item.ai_quality_score ?? 0) < minScore) {
      return false;
    }
    if (dateFrom || dateTo) {
      const { dateKey } = formatLocalDateKey(item.created_at, opts.timezone);
      if (dateFrom && dateKey < dateFrom) return false;
      if (dateTo && dateKey > dateTo) return false;
    }
    if (terms.length > 0) {
      const { localDateTime } = formatLocalDateKey(
        item.created_at,
        opts.timezone
      );
      const haystack = [
        item.file_name,
        localDateTime,
        item.ai_summary || "",
        item.ai_mood || "",
        ...(item.ai_tags || []),
        ...(item.best_platforms || []),
      ]
        .join(" ")
        .toLowerCase();
      return terms.every((term) => haystack.includes(term));
    }
    return true;
  });

  if (sortBy === "best_score") {
    matched = matched.sort(
      (a, b) =>
        (b.ai_quality_score ?? 0) - (a.ai_quality_score ?? 0) ||
        b.gallery_number - a.gallery_number
    );
  } else if (sortBy === "oldest") {
    matched = matched.sort((a, b) => a.gallery_number - b.gallery_number);
  }

  const items: VaultSearchResultItem[] = matched.slice(0, limit).map((item) => {
    const { localDateTime } = formatLocalDateKey(
      item.created_at,
      opts.timezone
    );
    return {
      gallery_number: item.gallery_number,
      file_name: item.file_name,
      date_local: localDateTime,
      created_at: item.created_at,
      source: item.source,
      mime_type: item.mime_type,
      ai_summary: item.ai_summary,
      ai_tags: item.ai_tags || [],
      ai_mood: item.ai_mood || null,
      ai_quality_score: item.ai_quality_score ?? null,
      best_platforms: item.best_platforms || [],
      aspect_ratio: item.aspect_ratio || null,
      posted_platforms: item.posted_platforms || [],
    };
  });

  let hint: string | undefined;
  if (sourceFilter === "phone_gallery" && sourceScoped.length === 0) {
    if (telegramUploadCount > 0) {
      hint = `Zero items exist with source='phone_gallery', but ${telegramUploadCount} item(s) exist in Telegram Upload (source='telegram_upload'). Do NOT fall back to Google Drive or Google Photos, and do NOT silently return Telegram Uploads without asking. Tell the creator there are 0 Phone Gallery items yet, and ask if they would like to see their latest Telegram Upload instead.`;
    } else {
      hint =
        "Zero items exist with source='phone_gallery'. Do NOT call scan_and_index_gallery or return Google Photos/Drive items. Tell the creator clearly that no photos/videos have been uploaded to their Phone Gallery yet, and invite them to upload via /gallery or send photos/videos directly in this Telegram chat.";
    }
  } else if (sourceFilter === "telegram_upload" && sourceScoped.length === 0) {
    hint =
      "Zero items exist with source='telegram_upload'. Do NOT fall back to Google Drive or Google Photos. Tell the creator they haven't sent any photos or videos directly in this Telegram chat yet.";
  } else if (unindexedCount > 0 && items.length === 0) {
    hint = `${unindexedCount} items have not been AI-indexed yet. Call scan_and_index_gallery to analyze them first.`;
  }

  return {
    total_active_in_gallery: sourceScoped.length,
    source_filter: sourceFilter,
    unindexed_count: unindexedCount,
    telegram_upload_count: telegramUploadCount,
    matched_count: items.length,
    items,
    ...(hint ? { hint } : {}),
  };
}
