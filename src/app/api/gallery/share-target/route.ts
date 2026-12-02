import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  ingestPhoneMediaFiles,
  type IncomingMediaFile,
} from "@/lib/gallery/phone-ingest";
import { MAX_UPLOAD_BYTES } from "@/lib/security";

export const runtime = "nodejs";

/**
 * PWA Web Share Target handler.
 * When the user installs the web app on their phone and shares photos/videos
 * directly from their phone's native Gallery app -> DBOT, the browser POSTs
 * multipart/form-data here and expects a 303 redirect to /gallery.
 */
export async function POST(req: Request) {
  const origin = new URL(req.url).origin;
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.redirect(`${origin}/login`, 303);
  }

  try {
    const formData = await req.formData();
    const incomingFiles: IncomingMediaFile[] = [];

    for (const value of formData.values()) {
      if (value instanceof File && value.size > 0 && value.size <= MAX_UPLOAD_BYTES) {
        const buffer = Buffer.from(await value.arrayBuffer());
        incomingFiles.push({
          buffer,
          fileName: value.name || "shared-media",
          mimeType: value.type || "",
        });
      }
    }

    if (incomingFiles.length === 0) {
      return NextResponse.redirect(`${origin}/gallery?shareError=empty`, 303);
    }

    const result = await ingestPhoneMediaFiles({
      userId: user.id,
      files: incomingFiles,
      notifyTelegram: true,
    });

    const params = new URLSearchParams();
    params.set("shared", String(result.uploaded.length));
    if (result.skipped.length > 0) {
      params.set("skipped", String(result.skipped.length));
    }

    return NextResponse.redirect(`${origin}/gallery?${params.toString()}`, 303);
  } catch {
    return NextResponse.redirect(`${origin}/gallery?shareError=failed`, 303);
  }
}
