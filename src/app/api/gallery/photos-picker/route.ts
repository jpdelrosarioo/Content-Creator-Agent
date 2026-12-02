import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  createPhotosPickerSession,
  pollAndImportPhotosSession,
} from "@/lib/google/photos-picker";
import { isValidPhotosSessionId } from "@/lib/security";

export const runtime = "nodejs";

export async function POST() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const session = await createPhotosPickerSession(user.id);
    return NextResponse.json(session);
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to start Google Photos Picker.",
      },
      { status: 500 }
    );
  }
}

export async function GET(req: Request) {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(req.url);
  const sessionId = url.searchParams.get("sessionId");
  if (!sessionId || !isValidPhotosSessionId(sessionId)) {
    return NextResponse.json(
      { error: "Missing or invalid sessionId." },
      { status: 400 }
    );
  }

  try {
    const result = await pollAndImportPhotosSession(user.id, sessionId);
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to import from Google Photos.",
      },
      { status: 500 }
    );
  }
}
