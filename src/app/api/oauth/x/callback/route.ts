import { NextResponse, type NextRequest } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { encryptSecret } from "@/lib/crypto";
import { clearCachedXOAuth2Tokens } from "@/lib/social/x-direct-adapter";

export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const oauthError = url.searchParams.get("error");
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

  const clearCookie = (res: NextResponse) => {
    res.cookies.set("x_oauth2_state", "", {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/api/oauth/x/callback",
      maxAge: 0,
    });
    return res;
  };

  if (oauthError) {
    return clearCookie(
      NextResponse.redirect(
        `${appUrl}/connections?error=${encodeURIComponent(`X OAuth error: ${oauthError}`)}`
      )
    );
  }

  const rawCookie = req.cookies.get("x_oauth2_state")?.value;
  if (!code || !state || !rawCookie) {
    return clearCookie(
      NextResponse.redirect(
        `${appUrl}/connections?error=x_oauth_missing_state`
      )
    );
  }

  let parsedCookie: { state: string; codeVerifier: string; userId: string };
  try {
    parsedCookie = JSON.parse(rawCookie);
  } catch {
    return clearCookie(
      NextResponse.redirect(
        `${appUrl}/connections?error=x_oauth_invalid_cookie`
      )
    );
  }

  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user || user.id !== parsedCookie.userId || state !== parsedCookie.state) {
    return clearCookie(
      NextResponse.redirect(
        `${appUrl}/connections?error=x_oauth_state_mismatch`
      )
    );
  }

  const clientId = process.env.X_CLIENT_ID?.trim();
  const clientSecret = process.env.X_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    return clearCookie(
      NextResponse.redirect(
        `${appUrl}/connections?error=${encodeURIComponent("X_CLIENT_ID and X_CLIENT_SECRET must be set in .env.local")}`
      )
    );
  }

  try {
    const basicAuth = Buffer.from(`${clientId}:${clientSecret}`).toString(
      "base64"
    );
    const tokenRes = await fetch("https://api.x.com/2/oauth2/token", {
      method: "POST",
      headers: {
        Authorization: `Basic ${basicAuth}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        code,
        grant_type: "authorization_code",
        client_id: clientId,
        redirect_uri: `${appUrl}/api/oauth/x/callback`,
        code_verifier: parsedCookie.codeVerifier,
      }).toString(),
    });

    const tokenText = await tokenRes.text();
    if (!tokenRes.ok) {
      throw new Error(`X token exchange failed (${tokenRes.status}): ${tokenText}`);
    }

    const tokens = JSON.parse(tokenText) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
      scope?: string;
    };

    if (!tokens.access_token) {
      throw new Error("X did not return an access_token.");
    }

    // Fetch @username for display
    let username = process.env.X_USERNAME || "x-account";
    try {
      const meRes = await fetch("https://api.x.com/2/users/me", {
        headers: { Authorization: `Bearer ${tokens.access_token}` },
      });
      if (meRes.ok) {
        const meJson = (await meRes.json()) as { data?: { username?: string } };
        if (meJson.data?.username) {
          username = meJson.data.username;
        }
      }
    } catch {
      // Non-fatal
    }

    const admin = createAdminClient();
    const { data: existingLate } = await admin
      .from("oauth_connections")
      .select("external_account_id, metadata")
      .eq("user_id", user.id)
      .eq("provider", "late_social")
      .maybeSingle();

    const prevMeta =
      (existingLate?.metadata as Record<string, unknown> | null) || {};
    const nextMeta = {
      ...prevMeta,
      x_oauth2: {
        username,
        encrypted_access_token: encryptSecret(tokens.access_token),
        encrypted_refresh_token: tokens.refresh_token
          ? encryptSecret(tokens.refresh_token)
          : null,
        scopes: tokens.scope ? tokens.scope.split(" ") : [],
        expires_at: tokens.expires_in
          ? new Date(Date.now() + tokens.expires_in * 1000).toISOString()
          : null,
        updated_at: new Date().toISOString(),
      },
    };

    const { error: upsertErr } = await admin.from("oauth_connections").upsert(
      {
        user_id: user.id,
        provider: "late_social",
        external_account_id: existingLate?.external_account_id || null,
        metadata: nextMeta,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id,provider" }
    );
    if (upsertErr) {
      throw new Error(`Failed to save X OAuth tokens: ${upsertErr.message}`);
    }

    clearCachedXOAuth2Tokens();

    return clearCookie(
      NextResponse.redirect(`${appUrl}/connections?connected=twitter`)
    );
  } catch (err) {
    const msg = encodeURIComponent(
      err instanceof Error ? err.message : "x_oauth_failed"
    );
    return clearCookie(
      NextResponse.redirect(`${appUrl}/connections?error=${msg}`)
    );
  }
}
