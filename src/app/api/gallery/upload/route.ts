import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  ingestPhoneMediaFiles,
  type IncomingMediaFile,
} from "@/lib/gallery/phone-ingest";
import { MAX_UPLOAD_BYTES } from "@/lib/security";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const formData = await req.formData();
    const lastModifiedRaw = formData.get("lastModified");
    const lastModifiedMs =
      typeof lastModifiedRaw === "string" ? Number(lastModifiedRaw) : NaN;
    const capturedAt =
      Number.isFinite(lastModifiedMs) && lastModifiedMs > 0
        ? new Date(lastModifiedMs).toISOString()
        : undefined;

    const incomingFiles: IncomingMediaFile[] = [];

    for (const value of formData.values()) {
      if (value instanceof File && value.size > 0) {
        if (value.size > MAX_UPLOAD_BYTES) {
          return NextResponse.json(
            {
              error: `File "${value.name}" exceeds maximum allowed size (100 MB).`,
            },
            { status: 413 }
          );
        }
        const buffer = Buffer.from(await value.arrayBuffer());
        incomingFiles.push({
          buffer,
          fileName: value.name || "phone-media",
          mimeType: value.type || "",
          capturedAt,
        });
      }
    }

    if (incomingFiles.length === 0) {
      return NextResponse.json(
        { error: "No file provided." },
        { status: 400 }
      );
    }

    const result = await ingestPhoneMediaFiles({
      userId: user.id,
      files: incomingFiles,
      notifyTelegram: false,
    });

    if (
      result.uploaded.length === 0 &&
      result.skipped.length === 0 &&
      result.errors.length > 0
    ) {
      return NextResponse.json(
        { error: result.errors[0].error, errors: result.errors },
        { status: 400 }
      );
    }

    return NextResponse.json({
      item: result.uploaded[0] ?? null,
      items: result.uploaded,
      skipped: result.skipped,
      errors: result.errors,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Upload failed." },
      { status: 500 }
    );
  }
}
