import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  hashPhoneSyncToken,
  ingestPhoneMediaFiles,
  type IncomingMediaFile,
} from "@/lib/gallery/phone-ingest";
import { MAX_UPLOAD_BYTES, safeCompare } from "@/lib/security";

export const runtime = "nodejs";

function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.get("authorization");
  if (authHeader && authHeader.toLowerCase().startsWith("bearer ")) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }
  const altHeader = req.headers.get("x-phone-sync-token")?.trim();
  if (altHeader) return altHeader;
  return null;
}

/**
 * Authenticated Phone Gallery Auto-Sync Endpoint.
 * Designed for iOS Shortcuts, Android MacroDroid / Tasker / FolderSync, or custom mobile scripts.
 *
 * Auth: `Authorization: Bearer cp_phone_...` (or `x-phone-sync-token` header)
 * Body:
 *   - `multipart/form-data` with one or more file fields (any field name, e.g. `file`, `files`, `media`)
 *   - OR raw binary body with `Content-Type: image/*` or `video/*` (ideal for 1-step iOS Shortcuts)
 */
export async function POST(req: Request) {
  const rawToken = extractBearerToken(req);
  if (!rawToken || !rawToken.startsWith("cp_phone_")) {
    return NextResponse.json(
      { error: "Missing or invalid Phone Sync token." },
      { status: 401 }
    );
  }

  const presentedHash = hashPhoneSyncToken(rawToken);
  const admin = createAdminClient();

  const { data: tokenRow, error: tokenErr } = await admin
    .from("phone_sync_tokens")
    .select("user_id, token_hash")
    .eq("token_hash", presentedHash)
    .maybeSingle();

  if (tokenErr || !tokenRow || !safeCompare(tokenRow.token_hash, presentedHash)) {
    return NextResponse.json(
      { error: "Invalid or revoked Phone Sync token." },
      { status: 401 }
    );
  }

  const userId = tokenRow.user_id as string;

  try {
    const contentType = (req.headers.get("content-type") || "").toLowerCase();
    const incomingFiles: IncomingMediaFile[] = [];

    const capturedAtHeader = req.headers.get("x-captured-at")?.trim();
    let capturedAt: string | undefined;
    if (capturedAtHeader) {
      const asNum = Number(capturedAtHeader);
      const parsed = Number.isFinite(asNum)
        ? new Date(asNum > 1e12 ? asNum : asNum * 1000)
        : new Date(capturedAtHeader);
      if (!Number.isNaN(parsed.getTime())) {
        capturedAt = parsed.toISOString();
      }
    }

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      for (const value of formData.values()) {
        if (value instanceof File && value.size > 0) {
          if (value.size > MAX_UPLOAD_BYTES) {
            return NextResponse.json(
              { error: `File "${value.name}" exceeds 100 MB limit.` },
              { status: 413 }
            );
          }
          const buffer = Buffer.from(await value.arrayBuffer());
          incomingFiles.push({
            buffer,
            fileName: value.name || "phone-media",
            mimeType: value.type || "",
            ...(capturedAt ? { capturedAt } : {}),
          });
        }
      }
    } else {
      // Raw binary upload (e.g., iOS Shortcuts "Request Body: File")
      const arrayBuf = await req.arrayBuffer();
      const buffer = Buffer.from(arrayBuf);
      if (buffer.length > MAX_UPLOAD_BYTES) {
        return NextResponse.json(
          { error: "File exceeds maximum allowed size (100 MB)." },
          { status: 413 }
        );
      }
      if (buffer.length > 0) {
        const headerFileName =
          req.headers.get("x-file-name") ||
          req.headers.get("x-filename") ||
          "phone-media";
        incomingFiles.push({
          buffer,
          fileName: decodeURIComponent(headerFileName),
          mimeType: contentType,
          ...(capturedAt ? { capturedAt } : {}),
        });
      }
    }

    if (incomingFiles.length === 0) {
      return NextResponse.json(
        { error: "No media files provided in request body." },
        { status: 400 }
      );
    }

    const result = await ingestPhoneMediaFiles({
      userId,
      files: incomingFiles,
      notifyTelegram: true,
    });

    await admin
      .from("phone_sync_tokens")
      .update({ last_used_at: new Date().toISOString() })
      .eq("user_id", userId);

    const status =
      result.uploaded.length === 0 &&
      result.skipped.length === 0 &&
      result.errors.length > 0
        ? 400
        : 200;

    return NextResponse.json(
      {
        ok: status === 200,
        uploadedCount: result.uploaded.length,
        skippedCount: result.skipped.length,
        uploaded: result.uploaded.map((item) => ({
          id: item.id,
          gallery_number: item.gallery_number,
          file_name: item.file_name,
          mime_type: item.mime_type,
        })),
        skipped: result.skipped,
        errors: result.errors,
      },
      { status }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Phone gallery sync failed.",
      },
      { status: 500 }
    );
  }
}
