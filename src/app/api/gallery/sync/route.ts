import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { syncGoogleDriveGallery } from "@/lib/google/drive";
import { isValidGoogleDriveId } from "@/lib/security";

export async function POST(req: Request) {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await req.json().catch(() => ({}))) as {
    driveFolderId?: string;
  };

  try {
    if (body.driveFolderId?.trim()) {
      const folderId = body.driveFolderId.trim();
      if (!isValidGoogleDriveId(folderId)) {
        return NextResponse.json(
          { error: "Invalid Google Drive folder ID format." },
          { status: 400 }
        );
      }

      const admin = createAdminClient();
      const { data: conn } = await admin
        .from("oauth_connections")
        .select("id, metadata")
        .eq("user_id", user.id)
        .eq("provider", "google")
        .single();

      if (!conn) {
        return NextResponse.json(
          { error: "Connect Google first before setting a Drive folder." },
          { status: 400 }
        );
      }

      const nextMeta = {
        ...((conn.metadata as Record<string, unknown>) || {}),
        drive_folder_id: folderId,
      };

      await admin
        .from("oauth_connections")
        .update({ metadata: nextMeta, updated_at: new Date().toISOString() })
        .eq("id", conn.id);
    }

    const result = await syncGoogleDriveGallery(user.id);
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gallery sync failed." },
      { status: 500 }
    );
  }
}
