import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { generatePhoneSyncToken } from "@/lib/gallery/phone-ingest";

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
    const { rawToken, tokenHash, tokenPrefix } = generatePhoneSyncToken();
    const admin = createAdminClient();
    const nowIso = new Date().toISOString();

    const { error } = await admin.from("phone_sync_tokens").upsert(
      {
        user_id: user.id,
        token_hash: tokenHash,
        token_prefix: tokenPrefix,
        created_at: nowIso,
        last_used_at: null,
      },
      { onConflict: "user_id" }
    );

    if (error) throw error;

    const origin =
      process.env.NEXT_PUBLIC_APP_URL?.replace(/\/+$/, "") ||
      new URL(req.url).origin;

    return NextResponse.json({
      token: rawToken,
      tokenPrefix,
      syncUrl: `${origin}/api/gallery/phone-sync`,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to generate Phone Sync token.",
      },
      { status: 500 }
    );
  }
}

export async function DELETE() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const admin = createAdminClient();
  const { error } = await admin
    .from("phone_sync_tokens")
    .delete()
    .eq("user_id", user.id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
