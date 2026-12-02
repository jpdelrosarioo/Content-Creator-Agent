import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSocialPublisher } from "@/lib/social/late-adapter";

export async function POST(req: Request) {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await req.json()) as {
    provider?: "telegram" | "google" | "phone_sync" | "social" | "all";
    accountId?: string;
  };

  if (!body.provider) {
    return NextResponse.json(
      { error: "provider is required." },
      { status: 400 }
    );
  }

  const admin = createAdminClient();

  try {
    if (body.provider === "telegram" || body.provider === "all") {
      await admin.from("telegram_links").delete().eq("user_id", user.id);
      await admin.from("telegram_link_tokens").delete().eq("user_id", user.id);
    }

    if (body.provider === "google" || body.provider === "all") {
      await admin
        .from("oauth_connections")
        .delete()
        .eq("user_id", user.id)
        .eq("provider", "google");
    }

    if (body.provider === "phone_sync" || body.provider === "all") {
      await admin
        .from("phone_sync_tokens")
        .delete()
        .eq("user_id", user.id);
    }

    if (body.provider === "social" || body.provider === "all") {
      const { data: lateConn } = await admin
        .from("oauth_connections")
        .select("external_account_id")
        .eq("user_id", user.id)
        .eq("provider", "late_social")
        .maybeSingle();

      if (lateConn?.external_account_id) {
        const publisher = getSocialPublisher();
        const accounts = await publisher.listConnectedAccounts(
          lateConn.external_account_id
        );

        if (body.provider === "social") {
          if (!body.accountId) {
            return NextResponse.json(
              { error: "accountId is required to unlink a social account." },
              { status: 400 }
            );
          }
          const target = accounts.find((a) => a.id === body.accountId);
          if (!target) {
            return NextResponse.json(
              { error: "Connected social account not found." },
              { status: 404 }
            );
          }
          await publisher.disconnectAccount(target.id);
        } else {
          await Promise.all(
            accounts.map((acc) =>
              publisher.disconnectAccount(acc.id).catch(() => {})
            )
          );
        }
      }
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to unlink";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
