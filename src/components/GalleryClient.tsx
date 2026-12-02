"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Images,
  Film,
  Cloud,
  MessageSquare,
  Smartphone,
  Search,
  Sparkles,
} from "lucide-react";
import { GalleryToolbar } from "@/components/GalleryToolbar";
import { useCachedQuery } from "@/lib/client-cache";
import type { MediaItem } from "@/types/database";

interface GalleryApiResponse {
  authenticated: boolean;
  items: MediaItem[];
}

function GallerySkeleton() {
  return (
    <div className="space-y-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-[#6e6e73]">
            Indexed Media
          </p>
          <h1 className="text-3xl font-semibold tracking-[-0.03em] text-[#1d1d1f]">
            Live Gallery
          </h1>
          <p className="max-w-xl text-[14.5px] leading-relaxed text-[#6e6e73]">
            Every photo or video synced from your Phone Gallery, Google Photos,
            Google Drive, or Telegram is numbered sequentially so you can say
            &ldquo;post #1&rdquo;.
          </p>
        </div>
        <div className="flex animate-pulse items-center gap-2">
          <div className="h-9 w-24 rounded-full bg-black/[0.06]" />
          <div className="h-9 w-32 rounded-full bg-black/[0.06]" />
          <div className="h-9 w-28 rounded-full bg-black/[0.08]" />
        </div>
      </header>

      <div className="grid animate-pulse gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div
            key={idx}
            className="flex flex-col justify-between rounded-3xl border border-black/[0.06] bg-white p-5 shadow-[0_2px_16px_-6px_rgba(0,0,0,0.06)]"
          >
            <div>
              <div className="flex items-center justify-between">
                <div className="h-5 w-14 rounded-full bg-black/[0.1]" />
                <div className="h-4 w-20 rounded-full bg-black/[0.06]" />
              </div>
              <div className="mt-4 aspect-video w-full rounded-2xl bg-black/[0.06]" />
              <div className="mt-4 h-4 w-3/4 rounded-full bg-black/[0.09]" />
              <div className="mt-2 space-y-1.5">
                <div className="h-3 w-full rounded-full bg-black/[0.05]" />
                <div className="h-3 w-5/6 rounded-full bg-black/[0.05]" />
              </div>
            </div>
            <div className="mt-4 flex items-center justify-between border-t border-black/[0.05] pt-3.5">
              <div className="h-3 w-16 rounded-full bg-black/[0.06]" />
              <div className="h-4 w-16 rounded-full bg-black/[0.06]" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function GalleryClient() {
  const searchParams = useSearchParams();
  const sharedCount = Number(searchParams.get("shared") || "0");
  const skippedCount = Number(searchParams.get("skipped") || "0");
  const shareError = searchParams.get("shareError");

  const { data, loading, refresh } = useCachedQuery<GalleryApiResponse>(
    "gallery",
    "/api/gallery"
  );
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<
    "all" | "phone" | "telegram" | "unposted" | "video" | "image"
  >("all");
  const [sortBy, setSortBy] = useState<"newest" | "best_score">("newest");

  const authenticated = data?.authenticated ?? false;
  const items = data?.items ?? [];

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = items.filter((item) => {
      if (filter === "phone" && item.source !== "phone_gallery") {
        return false;
      }
      if (filter === "telegram" && item.source !== "telegram_upload") {
        return false;
      }
      if (filter === "unposted" && (item.posted_platforms || []).length > 0) {
        return false;
      }
      if (filter === "video" && !item.mime_type.startsWith("video/")) {
        return false;
      }
      if (filter === "image" && !item.mime_type.startsWith("image/")) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        `#${item.gallery_number}`,
        item.file_name,
        item.ai_summary || "",
        item.ai_mood || "",
        ...(item.ai_tags || []),
        item.created_at.slice(0, 10),
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });

    if (sortBy === "best_score") {
      return [...list].sort(
        (a, b) =>
          (b.ai_quality_score ?? 0) - (a.ai_quality_score ?? 0) ||
          b.gallery_number - a.gallery_number
      );
    }
    return list;
  }, [items, query, filter, sortBy]);

  if (loading && !data) {
    return <GallerySkeleton />;
  }

  return (
    <div className="space-y-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-[#6e6e73]">
            Indexed Media
          </p>
          <h1 className="text-3xl font-semibold tracking-[-0.03em] text-[#1d1d1f]">
            Live Gallery
          </h1>
          <p className="max-w-xl text-[14.5px] leading-relaxed text-[#6e6e73]">
            Every photo or video synced from your Phone Gallery, Google Photos,
            Google Drive, or Telegram is numbered sequentially so you can say
            &ldquo;post #1&rdquo;.
          </p>
        </div>
        {authenticated && <GalleryToolbar onMutate={() => void refresh()} />}
      </header>

      {(sharedCount > 0 || skippedCount > 0 || shareError) && (
        <div className="rounded-2xl border border-emerald-600/20 bg-emerald-50/70 px-4 py-3 text-[13px] text-emerald-900">
          {shareError
            ? "Could not import shared media from your phone gallery. Try tapping Phone Gallery above."
            : `Imported ${sharedCount} item(s) from your Phone Gallery Share Sheet${
                skippedCount > 0 ? ` (${skippedCount} already in gallery)` : ""
              }. Your Telegram agent is indexing them now!`}
        </div>
      )}

      {!authenticated ? (
        <div className="rounded-3xl border border-black/[0.07] bg-white p-6 text-[13.5px] text-[#6e6e73]">
          Sign in to view your live numbered gallery.
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-black/[0.14] bg-white/70 p-14 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#f5f5f7] text-[#1d1d1f]">
            <Images className="h-5 w-5" />
          </div>
          <h2 className="mt-4 text-[16px] font-semibold tracking-[-0.02em] text-[#1d1d1f]">
            No media indexed yet
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-[13.5px] leading-relaxed text-[#6e6e73]">
            Upload a video above, pick from Google Photos, forward one to your
            Telegram bot, or connect Google in{" "}
            <Link
              href="/connections"
              className="text-[#1d1d1f] underline decoration-black/30 underline-offset-4 hover:decoration-black"
            >
              Connections
            </Link>
            .
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Search, Filter & AI Score Sort Bar */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 sm:max-w-sm">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#86868b]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search #number, filename, tag, mood, date..."
                className="w-full rounded-full border border-black/[0.08] bg-white py-2 pl-9 pr-4 text-[12.5px] text-[#1d1d1f] placeholder:text-[#86868b] focus:border-black/25 focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-full bg-white p-0.5 ring-1 ring-black/[0.08]">
                {(
                  [
                    ["all", "All"],
                    ["phone", "Phone"],
                    ["telegram", "Telegram"],
                    ["unposted", "Unposted"],
                    ["video", "Videos"],
                    ["image", "Photos"],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setFilter(key)}
                    className={`rounded-full px-3 py-1 text-[11.5px] font-medium transition ${
                      filter === key
                        ? "bg-[#1d1d1f] text-white"
                        : "text-[#6e6e73] hover:text-[#1d1d1f]"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() =>
                  setSortBy((prev) =>
                    prev === "newest" ? "best_score" : "newest"
                  )
                }
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[11.5px] font-medium ring-1 transition ${
                  sortBy === "best_score"
                    ? "bg-emerald-50 text-emerald-800 ring-emerald-600/25"
                    : "bg-white text-[#1d1d1f] ring-black/[0.08] hover:bg-neutral-50"
                }`}
              >
                <Sparkles className="h-3 w-3" />
                {sortBy === "best_score" ? "Sorted: Top AI Score" : "Sort: Top AI Score"}
              </button>
            </div>
          </div>

          {filteredItems.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-black/[0.12] bg-white/70 p-10 text-center text-[13.5px] text-[#6e6e73]">
              No gallery items match your current filter.
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredItems.map((item) => (
            <div
              key={item.id}
              className="flex flex-col justify-between rounded-3xl border border-black/[0.07] bg-white p-5 shadow-[0_2px_16px_-6px_rgba(0,0,0,0.06)] transition-all duration-200 hover:border-black/[0.14] hover:shadow-[0_8px_24px_-8px_rgba(0,0,0,0.1)]"
            >
              <div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#1d1d1f] px-2.5 py-0.5 text-[11.5px] font-semibold tabular-nums text-white">
                      <Film className="h-3 w-3" /> #{item.gallery_number}
                    </span>
                    {typeof item.ai_quality_score === "number" && (
                      <span className="inline-flex items-center rounded-full border border-emerald-600/20 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-emerald-700">
                        {item.ai_quality_score}/10
                      </span>
                    )}
                  </div>
                  <span className="inline-flex items-center gap-1 text-[11.5px] text-[#6e6e73]">
                    {item.source === "google_drive" ? (
                      <>
                        <Cloud className="h-3 w-3" /> Drive
                      </>
                    ) : item.source === "google_photos" ? (
                      <>
                        <Images className="h-3 w-3" /> Google Photos
                      </>
                    ) : item.source === "phone_gallery" ? (
                      <>
                        <Smartphone className="h-3 w-3" /> Phone Gallery
                      </>
                    ) : item.source === "telegram_upload" ? (
                      <>
                        <MessageSquare className="h-3 w-3" /> Telegram Upload
                      </>
                    ) : (
                      <>
                        <MessageSquare className="h-3 w-3" /> Vault
                      </>
                    )}
                  </span>
                </div>

                {item.public_url && item.mime_type.startsWith("video/") ? (
                  <video
                    src={item.public_url}
                    controls
                    preload="metadata"
                    className="mt-4 aspect-video w-full rounded-2xl border border-black/[0.07] bg-black object-cover"
                  />
                ) : item.public_url && item.mime_type.startsWith("image/") ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={item.public_url}
                    alt={item.file_name}
                    className="mt-4 aspect-video w-full rounded-2xl border border-black/[0.07] object-cover"
                  />
                ) : item.thumbnail_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={item.thumbnail_url}
                    alt={item.file_name}
                    className="mt-4 aspect-video w-full rounded-2xl border border-black/[0.07] object-cover"
                  />
                ) : null}

                <h3 className="mt-4 truncate text-[14px] font-medium tracking-[-0.01em] text-[#1d1d1f]">
                  {item.file_name}
                </h3>
                <p className="mt-1.5 line-clamp-3 text-[12.5px] leading-relaxed text-[#6e6e73]">
                  {item.ai_summary ||
                    `Ready for Telegram voice commands — say "Post #${item.gallery_number}".`}
                </p>
                {item.ai_tags && item.ai_tags.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-1">
                    {item.ai_tags.slice(0, 4).map((tag) => (
                      <span
                        key={tag}
                        className="rounded-full bg-[#f5f5f7] px-2 py-0.5 text-[10.5px] text-[#515154]"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-black/[0.06] pt-3.5 text-[11.5px]">
                <span className="tabular-nums text-[#86868b]">
                  {item.duration_sec ? `${item.duration_sec}s · ` : ""}
                  {new Date(item.created_at).toLocaleDateString(undefined, {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  })}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {item.posted_platforms && item.posted_platforms.length > 0 ? (
                    item.posted_platforms.map((p) => (
                      <span
                        key={p}
                        className="rounded-full bg-black/[0.07] px-2.5 py-0.5 text-[11px] font-medium text-[#1d1d1f]"
                      >
                        {p}
                      </span>
                    ))
                  ) : (
                    <span className="text-[#86868b]">Unposted</span>
                  )}
                </div>
              </div>
            </div>
          ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
