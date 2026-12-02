import { google } from "googleapis";
import { createAdminClient } from "@/lib/supabase/admin";
import { isValidGoogleDriveId } from "@/lib/security";
import { getAuthorizedGoogleClient } from "./oauth";

export interface SyncedMediaSummary {
  galleryNumber: number;
  fileName: string;
  mimeType: string;
}

type DriveSyncResult = {
  syncedCount: number;
  folderId: string | null;
  newItems: SyncedMediaSummary[];
};

const inFlightDriveSyncs = new Map<string, Promise<DriveSyncResult>>();

/**
 * Crawls all videos & images across the user's connected Google Drive
 * (or a specific folder if drive_folder_id is optionally set in metadata).
 * Deduplicates concurrent calls per user so duplicate #N rows cannot be inserted.
 */
export async function syncGoogleDriveGallery(
  userId: string
): Promise<DriveSyncResult> {
  const existing = inFlightDriveSyncs.get(userId);
  if (existing) return existing;

  const job = runGoogleDriveSync(userId).finally(() => {
    inFlightDriveSyncs.delete(userId);
  });
  inFlightDriveSyncs.set(userId, job);
  return job;
}

async function runGoogleDriveSync(userId: string): Promise<DriveSyncResult> {
  const { client, connection } = await getAuthorizedGoogleClient(userId);
  const metadata = (connection.metadata || {}) as { drive_folder_id?: string };
  const rawFolderId = metadata.drive_folder_id?.trim() || null;
  if (rawFolderId && !isValidGoogleDriveId(rawFolderId)) {
    throw new Error("Invalid Google Drive folder ID configured.");
  }
  const folderId = rawFolderId;

  const drive = google.drive({ version: "v3", auth: client });
  const q = folderId
    ? `'${folderId}' in parents and trashed = false and (mimeType contains 'video/' or mimeType contains 'image/')`
    : `trashed = false and (mimeType contains 'video/' or mimeType contains 'image/')`;

  const res = await drive.files.list({
    q,
    fields:
      "files(id, name, mimeType, size, thumbnailLink, videoMediaMetadata, createdTime)",
    orderBy: "createdTime desc",
    pageSize: 100,
  });

  const files = res.data.files || [];
  const supabase = createAdminClient();

  const { data: existing } = await supabase
    .from("media_items")
    .select("external_file_id")
    .eq("user_id", userId)
    .eq("source", "google_drive");

  const existingIds = new Set(
    (existing || []).map((row) => row.external_file_id).filter(Boolean)
  );

  const newItems: SyncedMediaSummary[] = [];

  for (const file of files) {
    if (!file.id || existingIds.has(file.id)) continue;

    const { data: nextNum, error: numErr } = await supabase.rpc(
      "next_gallery_number",
      { p_user_id: userId }
    );
    if (numErr) throw numErr;

    const galleryNumber = nextNum as number;
    const fileName = file.name || `drive-media-${galleryNumber}`;
    const mimeType = file.mimeType || "video/mp4";
    const durationMs = file.videoMediaMetadata?.durationMillis;
    const durationSec = durationMs
      ? Math.round(Number(durationMs) / 1000)
      : null;

    const { error: insertErr } = await supabase.from("media_items").insert({
      user_id: userId,
      gallery_number: galleryNumber,
      source: "google_drive",
      external_file_id: file.id,
      file_name: fileName,
      mime_type: mimeType,
      file_size_bytes: file.size ? Number(file.size) : null,
      duration_sec: durationSec,
      thumbnail_url: file.thumbnailLink || null,
      ...(file.createdTime ? { created_at: file.createdTime } : {}),
    });

    if (!insertErr) {
      newItems.push({ galleryNumber, fileName, mimeType });
    }
  }

  return { syncedCount: newItems.length, folderId, newItems };
}

export async function downloadDriveFileBuffer(
  userId: string,
  fileId: string
): Promise<Buffer> {
  const { client } = await getAuthorizedGoogleClient(userId);
  const drive = google.drive({ version: "v3", auth: client });
  const res = await drive.files.get(
    { fileId, alt: "media" },
    { responseType: "arraybuffer" }
  );
  return Buffer.from(res.data as ArrayBuffer);
}
