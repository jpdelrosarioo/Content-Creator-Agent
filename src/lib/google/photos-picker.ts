import { createAdminClient } from "@/lib/supabase/admin";
import {
  hasDisallowedActiveContentSignature,
  isTrustedGooglePhotosUrl,
  isValidPhotosSessionId,
  MAX_UPLOAD_BYTES,
  validateMediaMimeType,
} from "@/lib/security";
import { getAuthorizedGoogleClient } from "./oauth";

const PICKER_BASE = "https://photospicker.googleapis.com/v1";

async function getAccessToken(userId: string): Promise<string> {
  const { client } = await getAuthorizedGoogleClient(userId);
  const tokenRes = await client.getAccessToken();
  const token = tokenRes.token;
  if (!token) {
    throw new Error(
      "Could not obtain Google access token. Please click Reconnect Google."
    );
  }
  return token;
}

export async function createPhotosPickerSession(userId: string): Promise<{
  sessionId: string;
  pickerUri: string;
}> {
  const accessToken = await getAccessToken(userId);
  const res = await fetch(`${PICKER_BASE}/sessions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({}),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(
      `Google Photos Picker error (${res.status}). Make sure "Google Photos Picker API" is enabled in Google Cloud Console and click Reconnect Google. Details: ${text}`
    );
  }

  const data = (await res.json()) as { id?: string; pickerUri?: string };
  if (!data.id || !data.pickerUri) {
    throw new Error("Google Photos Picker did not return a session ID/URI.");
  }

  return { sessionId: data.id, pickerUri: data.pickerUri };
}

interface PickerMediaItem {
  id: string;
  type?: "PHOTO" | "VIDEO";
  mediaFile?: {
    baseUrl?: string;
    mimeType?: string;
    filename?: string;
  };
}

export async function pollAndImportPhotosSession(
  userId: string,
  sessionId: string
): Promise<{
  ready: boolean;
  importedCount: number;
  items: Array<{ galleryNumber: number; fileName: string }>;
}> {
  if (!isValidPhotosSessionId(sessionId)) {
    throw new Error("Invalid Photos Picker sessionId.");
  }

  const accessToken = await getAccessToken(userId);

  const sessionRes = await fetch(
    `${PICKER_BASE}/sessions/${encodeURIComponent(sessionId)}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!sessionRes.ok) {
    const text = await sessionRes.text();
    throw new Error(`Photos Picker session check failed (${sessionRes.status}): ${text}`);
  }

  const session = (await sessionRes.json()) as { mediaItemsSet?: boolean };
  if (!session.mediaItemsSet) {
    return { ready: false, importedCount: 0, items: [] };
  }

  // Fetch all picked media items
  const listRes = await fetch(
    `${PICKER_BASE}/mediaItems?sessionId=${encodeURIComponent(sessionId)}&pageSize=50`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!listRes.ok) {
    const text = await listRes.text();
    throw new Error(`Failed to list picked Google Photos (${listRes.status}): ${text}`);
  }

  const listData = (await listRes.json()) as { mediaItems?: PickerMediaItem[] };
  const picked = listData.mediaItems || [];
  const supabase = createAdminClient();
  const imported: Array<{ galleryNumber: number; fileName: string }> = [];

  for (const item of picked) {
    const baseUrl = item.mediaFile?.baseUrl;
    if (!baseUrl || !isTrustedGooglePhotosUrl(baseUrl)) continue;

    const isVideo =
      item.type === "VIDEO" ||
      (item.mediaFile?.mimeType || "").startsWith("video/");
    const rawMimeType =
      item.mediaFile?.mimeType || (isVideo ? "video/mp4" : "image/jpeg");
    const mimeCheck = validateMediaMimeType(rawMimeType);
    if (!mimeCheck.valid) continue;

    const mimeType = mimeCheck.normalizedMime;
    const downloadUrl = isVideo ? `${baseUrl}=dv` : `${baseUrl}=d`;

    const fileRes = await fetch(downloadUrl, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!fileRes.ok) continue;

    const buffer = Buffer.from(await fileRes.arrayBuffer());
    if (
      buffer.length === 0 ||
      buffer.length > MAX_UPLOAD_BYTES ||
      hasDisallowedActiveContentSignature(buffer)
    ) {
      continue;
    }

    const { data: nextNum, error: numErr } = await supabase.rpc(
      "next_gallery_number",
      { p_user_id: userId }
    );
    if (numErr) throw numErr;

    const galleryNumber = nextNum as number;
    const ext = mimeCheck.ext;
    const fileName =
      item.mediaFile?.filename || `google-photo-${galleryNumber}.${ext}`;
    const storagePath = `${userId}/gphotos-${galleryNumber}.${ext}`;

    const { error: uploadErr } = await supabase.storage
      .from("media-vault")
      .upload(storagePath, buffer, {
        contentType: mimeType,
        upsert: true,
      });
    if (uploadErr) continue;

    const { data: urlData } = supabase.storage
      .from("media-vault")
      .getPublicUrl(storagePath);

    // Try inserting with source='google_photos', falling back to 'telegram_vault' if migration 0003 hasn't been run yet
    const itemWithTime = item as PickerMediaItem & { createTime?: string };
    const rowPayload = {
      user_id: userId,
      gallery_number: galleryNumber,
      source: "google_photos",
      external_file_id: item.id,
      storage_path: storagePath,
      public_url: urlData.publicUrl,
      file_name: fileName,
      mime_type: mimeType,
      file_size_bytes: buffer.length,
      ...(itemWithTime.createTime ? { created_at: itemWithTime.createTime } : {}),
    };

    const { error: insertErr } = await supabase
      .from("media_items")
      .insert(rowPayload);

    if (insertErr) {
      const { error: fallbackErr } = await supabase
        .from("media_items")
        .insert({ ...rowPayload, source: "telegram_vault" });
      if (fallbackErr) continue;
    }

    imported.push({ galleryNumber, fileName });
  }

  // Clean up picker session
  await fetch(`${PICKER_BASE}/sessions/${encodeURIComponent(sessionId)}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${accessToken}` },
  }).catch(() => {});

  return { ready: true, importedCount: imported.length, items: imported };
}
