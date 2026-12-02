import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  createTelegramAlbumBatcher,
  formatTelegramUploadSummary,
  type SavedTelegramMedia,
} from "./album-batcher";

function makeSaved(
  overrides: Partial<SavedTelegramMedia> & { galleryNumber: number }
): SavedTelegramMedia {
  return {
    chatId: 12345,
    userId: "creator-1",
    kind: "Photo",
    fileName: `photo-${overrides.galleryNumber}.jpg`,
    source: "telegram_upload",
    ...overrides,
  };
}

describe("TelegramAlbumBatcher", () => {
  it("flushes a single non-album upload immediately with source telegram_upload", async () => {
    const flushed: SavedTelegramMedia[][] = [];
    const batcher = createTelegramAlbumBatcher({
      debounceMs: 50,
      onFlush: async (items) => {
        flushed.push(items);
      },
    });

    await batcher.add(makeSaved({ galleryNumber: 101 }));

    assert.equal(flushed.length, 1);
    assert.equal(flushed[0].length, 1);
    assert.equal(flushed[0][0].source, "telegram_upload");
    assert.equal(flushed[0][0].galleryNumber, 101);
  });

  it("batches multiple items sharing a mediaGroupId into one combined flush", async () => {
    const flushed: SavedTelegramMedia[][] = [];
    const batcher = createTelegramAlbumBatcher({
      debounceMs: 40,
      onFlush: async (items) => {
        flushed.push(items);
      },
    });

    await batcher.add(makeSaved({ galleryNumber: 103, mediaGroupId: "grp-1", kind: "Video" }));
    await batcher.add(makeSaved({ galleryNumber: 101, mediaGroupId: "grp-1", kind: "Photo" }));
    await batcher.add(makeSaved({ galleryNumber: 102, mediaGroupId: "grp-1", kind: "Photo" }));

    assert.equal(flushed.length, 0);

    await new Promise((r) => setTimeout(r, 80));

    assert.equal(flushed.length, 1);
    assert.deepEqual(
      flushed[0].map((i) => i.galleryNumber),
      [101, 102, 103]
    );
  });

  it("formats a clean single summary for multi-item Telegram Uploads", () => {
    const text = formatTelegramUploadSummary([
      makeSaved({ galleryNumber: 101, kind: "Photo" }),
      makeSaved({ galleryNumber: 102, kind: "Photo" }),
      makeSaved({ galleryNumber: 103, kind: "Video" }),
    ]);

    assert.match(text, /3 Telegram Uploads/);
    assert.match(text, /#101/);
    assert.match(text, /#103/);
    assert.match(text, /2 photos/);
    assert.match(text, /1 video/);
  });
});
