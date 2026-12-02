import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { searchMediaVault } from "./vault-search";
import type { MediaItem } from "@/types/database";

function makeItem(overrides: Partial<MediaItem> & { gallery_number: number; source: MediaItem["source"] }): MediaItem {
  return {
    id: `item-${overrides.gallery_number}`,
    user_id: "creator-1",
    external_file_id: null,
    storage_path: null,
    public_url: `https://example.com/${overrides.gallery_number}.jpg`,
    thumbnail_url: null,
    file_name: `media-${overrides.gallery_number}.jpg`,
    mime_type: "image/jpeg",
    file_size_bytes: 1024,
    duration_sec: null,
    ai_summary: null,
    ai_tags: [],
    ai_mood: null,
    ai_quality_score: null,
    best_platforms: [],
    aspect_ratio: "4:5",
    is_archived: false,
    posted_platforms: [],
    created_at: "2026-12-02T10:00:00.000Z",
    ...overrides,
  };
}

describe("searchMediaVault", () => {
  it("keeps Phone Gallery strictly isolated and offers Telegram Upload when Phone Gallery is empty", () => {
    const items: MediaItem[] = [
      makeItem({ gallery_number: 100, source: "google_drive", ai_summary: null }),
      makeItem({ gallery_number: 99, source: "google_photos", ai_summary: "Beach sunset" }),
      makeItem({ gallery_number: 101, source: "telegram_upload", ai_summary: "Coffee cup" }),
    ];

    const result = searchMediaVault(items, {
      source: "phone_gallery",
      mediaType: "image",
      timezone: "Asia/Manila",
    });

    assert.equal(result.matched_count, 0);
    assert.deepEqual(result.items, []);
    assert.equal(result.unindexed_count, 0);
    assert.equal(result.telegram_upload_count, 1);
    assert.ok(result.hint);
    assert.match(result.hint, /Telegram Upload/i);
    assert.match(result.hint, /Do NOT.*Google/i);
  });

  it("reports empty Phone Gallery with no Telegram Upload offer when both are empty", () => {
    const items: MediaItem[] = [
      makeItem({ gallery_number: 100, source: "google_drive", ai_summary: null }),
      makeItem({ gallery_number: 99, source: "google_photos", ai_summary: "Beach" }),
    ];

    const result = searchMediaVault(items, {
      source: "phone_gallery",
      timezone: "Asia/Manila",
    });

    assert.equal(result.matched_count, 0);
    assert.equal(result.unindexed_count, 0);
    assert.equal(result.telegram_upload_count, 0);
    assert.ok(result.hint);
    assert.match(result.hint, /Zero items exist with source='phone_gallery'/i);
  });

  it("returns only Telegram Upload items when filtered by telegram_upload", () => {
    const items: MediaItem[] = [
      makeItem({ gallery_number: 100, source: "google_drive" }),
      makeItem({ gallery_number: 101, source: "phone_gallery" }),
      makeItem({ gallery_number: 102, source: "telegram_upload" }),
    ];

    const result = searchMediaVault(items, {
      source: "telegram_upload",
      timezone: "Asia/Manila",
    });

    assert.equal(result.matched_count, 1);
    assert.equal(result.items[0].gallery_number, 102);
    assert.equal(result.items[0].source, "telegram_upload");
  });

  it("searches across all active sources when no source filter is specified", () => {
    const items: MediaItem[] = [
      makeItem({ gallery_number: 100, source: "google_drive" }),
      makeItem({ gallery_number: 101, source: "phone_gallery" }),
      makeItem({ gallery_number: 102, source: "telegram_upload" }),
      makeItem({ gallery_number: 103, source: "telegram_upload", is_archived: true }),
    ];

    const result = searchMediaVault(items, {
      source: "all",
      timezone: "Asia/Manila",
    });

    assert.equal(result.matched_count, 3);
    assert.deepEqual(
      result.items.map((i) => i.gallery_number),
      [102, 101, 100]
    );
  });
});
