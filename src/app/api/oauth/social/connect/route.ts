import { NextResponse } from "next/server";
import { z } from "zod";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSocialPublisher } from "@/lib/social/late-adapter";
import { ALL_PLATFORMS, type SocialPlatform } from "@/types/database";

const BodySchema = z.object({
  platform: z.enum(ALL_PLATFORMS as [SocialPlatform, ...SocialPlatform[]]),
});

export async function POST(req: Request) {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const parsed = BodySchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid social platform." },
      { status: 400 }
    );
  }

  try {
    // Route X/Twitter directly to our OAuth 2.0 PKCE flow (with media.write scope)
    // when X_CLIENT_ID + X_CLIENT_SECRET are configured, bypassing Zernio X billing.
    if (
      parsed.data.platform === "twitter" &&
      process.env.X_CLIENT_ID?.trim() &&
      process.env.X_CLIENT_SECRET?.trim()
    ) {
      return NextResponse.json({ connectUrl: "/api/oauth/x" });
    }

    const admin = createAdminClient();
    const publisher = getSocialPublisher();

    const { data: existing } = await admin
      .from("oauth_connections")
      .select("*")
      .eq("user_id", user.id)
      .eq("provider", "late_social")
      .single();

    let profileId = existing?.external_account_id as string | null;
    if (!profileId) {
      profileId = await publisher.ensureProfile(user.id, user.email || undefined);
      await admin.from("oauth_connections").upsert(
        {
          user_id: user.id,
          provider: "late_social",
          external_account_id: profileId,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id,provider" }
      );
    }

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
    const connectUrl = await publisher.createConnectUrl({
      userId: user.id,
      profileId,
      platform: parsed.data.platform,
      redirectUrl: `${appUrl}/connections?connected=${parsed.data.platform}`,
    });

    return NextResponse.json({ connectUrl });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to initialize social connection.",
      },
      { status: 500 }
    );
  }
}
