import crypto from "crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  hasDisallowedActiveContentSignature,
  MAX_UPLOAD_BYTES,
  validateMediaMimeType,
} from "@/lib/security";
import { getTelegramBot } from "@/lib/telegram/bot";
import { ensureMediaAnalyzed } from "@/lib/agent/media-analyzer";
import type { MediaItem } from "@/types/database";

const EXT_TO_MIME: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  heic: "image/heic",
  heif: "image/heif",
  mp4: "video/mp4",
  mov: "video/quicktime",
  webm: "video/webm",
  mpeg: "video/mpeg",
  mpg: "video/mpeg",
  avi: "video/x-msvideo",
  "3gp": "video/3gpp",
  mkv: "video/x-matroska",
};

export interface IncomingMediaFile {
  buffer: Buffer;
  fileName: string;
  mimeType: string;
  capturedAt?: string;
}

export interface IngestResult {
  uploaded: MediaItem[];
  skipped: Array<{ fileName: string; galleryNumber: number; reason: string }>;
  errors: Array<{ fileName: string; error: string }>;
}

/**
 * Resolve a safe MIME type from either the declared Content-Type or filename extension.
 * Mobile automation tools (iOS Shortcuts, MacroDroid, Tasker) often send
 * application/octet-stream or an empty Content-Type alongside a valid extension.
 */
export function resolvePhoneMediaMime(
  declaredMime: string,
  fileName: string
): { valid: boolean; normalizedMime: string; ext: string } {
  const direct = validateMediaMimeType(declaredMime || "");
  if (direct.valid) return direct;

  const dotIdx = fileName.lastIndexOf(".");
  if (dotIdx !== -1) {
    const ext = fileName.slice(dotIdx + 1).trim().toLowerCase();
    const inferred = EXT_TO_MIME[ext];
    if (inferred) {
      return validateMediaMimeType(inferred);
    }
  }

  return { valid: false, normalizedMime: declaredMime || "", ext: "" };
}

export async function ingestPhoneMediaFiles(params: {
  userId: string;
  files: IncomingMediaFile[];
  notifyTelegram?: boolean;
}): Promise<IngestResult> {
  const { userId, files, notifyTelegram = false } = params;
  const admin = createAdminClient();

  const uploaded: MediaItem[] = [];
  const skipped: Array<{
    fileName: string;
    galleryNumber: number;
    reason: string;
  }> = [];
  const errors: Array<{ fileName: string; error: string }> = [];

  for (const file of files) {
    const rawName = file.fileName || "phone-media";
    try {
      if (file.buffer.length <= 0 || file.buffer.length > MAX_UPLOAD_BYTES) {
        errors.push({
          fileName: rawName,
          error: "File size must be between 1 byte and 100 MB.",
        });
        continue;
      }

      const mimeCheck = resolvePhoneMediaMime(file.mimeType, rawName);
      if (!mimeCheck.valid) {
        errors.push({
          fileName: rawName,
          error:
            "Unsupported media type. Allowed: MP4, MOV, WebM, MPEG, AVI, 3GP, MKV, JPEG, PNG, WebP, GIF, HEIC.",
        });
        continue;
      }

      if (hasDisallowedActiveContentSignature(file.buffer)) {
        errors.push({
          fileName: rawName,
          error: "Disallowed active content detected in uploaded file.",
        });
        continue;
      }

      const contentHash = crypto
        .createHash("sha256")
        .update(file.buffer)
        .digest("hex");
      const externalFileId = `sha256:${contentHash}`;

      // Deduplicate against previously synced phone gallery items
      const { data: existing } = await admin
        .from("media_items")
        .select("gallery_number, file_name")
        .eq("user_id", userId)
        .eq("source", "phone_gallery")
        .eq("external_file_id", externalFileId)
        .maybeSingle();

      if (existing) {
        skipped.push({
          fileName: rawName,
          galleryNumber: existing.gallery_number as number,
          reason: "Already synced to gallery",
        });
        continue;
      }

      const { data: nextNum, error: numErr } = await admin.rpc(
        "next_gallery_number",
        { p_user_id: userId }
      );
      if (numErr) throw numErr;

      const galleryNumber = nextNum as number;
      const ext = mimeCheck.ext;
      const mimeType = mimeCheck.normalizedMime;
      const storagePath = `${userId}/phone-${galleryNumber}.${ext}`;

      const { error: uploadErr } = await admin.storage
        .from("media-vault")
        .upload(storagePath, file.buffer, {
          contentType: mimeType,
          upsert: true,
        });
      if (uploadErr) throw uploadErr;

      const { data: urlData } = admin.storage
        .from("media-vault")
        .getPublicUrl(storagePath);

      const fallbackName = `phone-${galleryNumber}.${ext}`;
      const safeFileName = (rawName || fallbackName)
        .replace(/[^\w.\-() ]+/g, "_")
        .slice(0, 180);

      const validCapturedAt =
        file.capturedAt && !Number.isNaN(new Date(file.capturedAt).getTime())
          ? new Date(file.capturedAt).toISOString()
          : undefined;

      const { data: item, error: insertErr } = await admin
        .from("media_items")
        .insert({
          user_id: userId,
          gallery_number: galleryNumber,
          source: "phone_gallery",
          external_file_id: externalFileId,
          storage_path: storagePath,
          public_url: urlData.publicUrl,
          file_name: safeFileName,
          mime_type: mimeType,
          file_size_bytes: file.buffer.length,
          ...(validCapturedAt ? { created_at: validCapturedAt } : {}),
        })
        .select("*")
        .single();

      if (insertErr) throw insertErr;
      const savedItem = item as MediaItem;
      uploaded.push(savedItem);

      // Kick off AI indexing in the background so the agent immediately knows what's inside
      void ensureMediaAnalyzed(userId, savedItem).catch(() => {});
    } catch (err) {
      errors.push({
        fileName: rawName,
        error: err instanceof Error ? err.message : "Upload failed.",
      });
    }
  }

  if (notifyTelegram && uploaded.length > 0 && process.env.TELEGRAM_BOT_TOKEN) {
    try {
      const { data: tgLink } = await admin
        .from("telegram_links")
        .select("telegram_chat_id")
        .eq("user_id", userId)
        .maybeSingle();

      if (tgLink?.telegram_chat_id) {
        const bot = getTelegramBot();
        const lines = uploaded.map((item) => {
          const kind = item.mime_type.startsWith("video/") ? "Video" : "Photo";
          return `• *${kind} #${item.gallery_number}* — \`${item.file_name}\``;
        });
        await bot.api
          .sendMessage(
            tgLink.telegram_chat_id,
            `Synced ${uploaded.length} item(s) from your Phone Gallery!\n${lines.join("\n")}\n\nSay "Post #${uploaded[0].gallery_number} to TikTok and Instagram" whenever you're ready.`,
            { parse_mode: "Markdown" }
          )
          .catch(() => {});
      }
    } catch {
      // Non-fatal: media is already saved in the gallery
    }
  }

  return { uploaded, skipped, errors };
}

export function hashPhoneSyncToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken, "utf8").digest("hex");
}

export function generatePhoneSyncToken(): {
  rawToken: string;
  tokenHash: string;
  tokenPrefix: string;
} {
  const secret = crypto.randomBytes(24).toString("hex");
  const rawToken = `cp_phone_${secret}`;
  const tokenHash = hashPhoneSyncToken(rawToken);
  const tokenPrefix = `${rawToken.slice(0, 15)}...${rawToken.slice(-4)}`;
  return { rawToken, tokenHash, tokenPrefix };
}
