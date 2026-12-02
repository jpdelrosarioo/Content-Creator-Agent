import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSocialPublisher } from "@/lib/social/late-adapter";
import { isDirectXConfigured } from "@/lib/social/x-direct-adapter";
import type { ConnectedSocialAccount } from "@/lib/social/publisher";

export async function GET() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({
      authenticated: false,
      telegramConnected: false,
      telegramUsername: null,
      googleConnected: false,
      driveFolderId: "",
      phoneSyncConnected: false,
      phoneSyncTokenPrefix: null,
      phoneSyncLastUsedAt: null,
      connectedSocials: [] as ConnectedSocialAccount[],
    });
  }

  const admin = createAdminClient();
  const [{ data: tgLink }, { data: oauthRows }, { data: phoneTokenRow }] =
    await Promise.all([
      admin
        .from("telegram_links")
        .select("telegram_username")
        .eq("user_id", user.id)
        .maybeSingle(),
      admin
        .from("oauth_connections")
        .select("provider, external_account_id, metadata")
        .eq("user_id", user.id),
      admin
        .from("phone_sync_tokens")
        .select("token_prefix, last_used_at")
        .eq("user_id", user.id)
        .maybeSingle(),
    ]);

  const phoneSyncConnected = Boolean(phoneTokenRow);
  const phoneSyncTokenPrefix = phoneTokenRow?.token_prefix || null;
  const phoneSyncLastUsedAt = phoneTokenRow?.last_used_at || null;

  const telegramConnected = Boolean(tgLink);
  const telegramUsername = tgLink?.telegram_username || null;

  const googleRow = (oauthRows || []).find((r) => r.provider === "google");
  const googleConnected = Boolean(googleRow);
  const driveFolderId =
    ((googleRow?.metadata || {}) as { drive_folder_id?: string })
      .drive_folder_id || "";

  let connectedSocials: ConnectedSocialAccount[] = [];
  const lateRow = (oauthRows || []).find((r) => r.provider === "late_social");
  if (lateRow?.external_account_id) {
    try {
      connectedSocials = await getSocialPublisher().listConnectedAccounts(
        lateRow.external_account_id
      );
    } catch {
      // Ignore if Late is unreachable
    }
  }
  if (
    isDirectXConfigured() &&
    !connectedSocials.some((a) => a.platform === "twitter")
  ) {
    connectedSocials.push({
      id: "x-direct",
      platform: "twitter",
      username: process.env.X_USERNAME || "x-direct",
      displayName: "X (Direct API)",
    });
  }

  return NextResponse.json({
    authenticated: true,
    telegramConnected,
    telegramUsername,
    googleConnected,
    driveFolderId,
    phoneSyncConnected,
    phoneSyncTokenPrefix,
    phoneSyncLastUsedAt,
    connectedSocials,
  });
}
