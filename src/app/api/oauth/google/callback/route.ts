import { NextResponse, type NextRequest } from "next/server";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { google } from "googleapis";
import { createGoogleOAuthClient, GOOGLE_SCOPES } from "@/lib/google/oauth";
import { syncGoogleDriveGallery } from "@/lib/google/drive";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { encryptSecret } from "@/lib/crypto";
import {
  GOOGLE_OAUTH_STATE_COOKIE,
  verifySignedOAuthState,
} from "@/lib/security";

export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const oauthError = url.searchParams.get("error");
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

  const clearStateCookie = (res: NextResponse) => {
    res.cookies.set(GOOGLE_OAUTH_STATE_COOKIE, "", {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/api/oauth/google/callback",
      maxAge: 0,
    });
    return res;
  };

  // Check current session to determine whether this is a workspace-connect flow or login flow
  const serverSupabase = await createServerSupabaseClient();
  const {
    data: { user: existingUser },
  } = await serverSupabase.auth.getUser();

  const errorRedirectPath = existingUser ? "/connections" : "/login";

  if (oauthError) {
    return clearStateCookie(
      NextResponse.redirect(
        `${appUrl}${errorRedirectPath}?error=${encodeURIComponent(oauthError)}`
      )
    );
  }

  if (!code || !state) {
    return clearStateCookie(
      NextResponse.redirect(
        `${appUrl}${errorRedirectPath}?error=google_oauth_missing_params`
      )
    );
  }

  const stateCookie = req.cookies.get(GOOGLE_OAUTH_STATE_COOKIE)?.value;
  const isConnectMode = Boolean(
    existingUser &&
      stateCookie &&
      verifySignedOAuthState(stateCookie, state, existingUser.id)
  );
  const isLoginMode = Boolean(
    !isConnectMode &&
      stateCookie &&
      verifySignedOAuthState(stateCookie, state, "login")
  );

  if (!isConnectMode && !isLoginMode) {
    return clearStateCookie(
      NextResponse.redirect(
        `${appUrl}${errorRedirectPath}?error=google_oauth_invalid_state`
      )
    );
  }

  const pendingSessionCookies: Array<{
    name: string;
    value: string;
    options?: CookieOptions;
  }> = [];

  try {
    const client = createGoogleOAuthClient();
    const { tokens } = await client.getToken(code);

    if (!tokens.access_token) {
      throw new Error("Google did not return an access_token.");
    }

    client.setCredentials(tokens);
    const oauth2 = google.oauth2({ version: "v2", auth: client });
    const { data: googleUser } = await oauth2.userinfo.get();

    const googleEmail = googleUser.email?.trim().toLowerCase() || null;
    const googleName = googleUser.name?.trim() || undefined;

    const admin = createAdminClient();
    let userId: string;

    if (isConnectMode && existingUser) {
      userId = existingUser.id;
    } else {
      if (!googleEmail || googleUser.verified_email === false) {
        throw new Error("Google account must have a verified email address.");
      }

      // Generate a one-time magiclink token (creates the auth user automatically if new)
      const { data: linkData, error: linkErr } =
        await admin.auth.admin.generateLink({
          type: "magiclink",
          email: googleEmail,
          options: {
            data: googleName ? { full_name: googleName } : undefined,
          },
        });

      if (linkErr || !linkData?.properties?.hashed_token) {
        throw new Error(
          linkErr?.message || "Failed to sign in with Google account."
        );
      }

      const authClient = createServerClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        {
          cookies: {
            getAll() {
              return req.cookies.getAll();
            },
            setAll(
              cookiesToSet: Array<{
                name: string;
                value: string;
                options?: CookieOptions;
              }>
            ) {
              pendingSessionCookies.push(...cookiesToSet);
            },
          },
        }
      );

      const { data: verified, error: verifyErr } =
        await authClient.auth.verifyOtp({
          token_hash: linkData.properties.hashed_token,
          type: "magiclink",
        });

      if (verifyErr || !verified.user) {
        throw new Error(
          verifyErr?.message || "Failed to establish user session."
        );
      }

      userId = verified.user.id;
    }

    // Preserve any existing refresh token if Google didn't re-issue one
    let encryptedRefreshToken: string | null = tokens.refresh_token
      ? encryptSecret(tokens.refresh_token)
      : null;

    if (!encryptedRefreshToken) {
      const { data: existingConn } = await admin
        .from("oauth_connections")
        .select("encrypted_refresh_token")
        .eq("user_id", userId)
        .eq("provider", "google")
        .maybeSingle();
      encryptedRefreshToken = existingConn?.encrypted_refresh_token ?? null;
    }

    await admin.from("oauth_connections").upsert(
      {
        user_id: userId,
        provider: "google",
        external_account_id: googleEmail,
        encrypted_access_token: encryptSecret(tokens.access_token),
        encrypted_refresh_token: encryptedRefreshToken,
        scopes: GOOGLE_SCOPES,
        expires_at: tokens.expiry_date
          ? new Date(tokens.expiry_date).toISOString()
          : null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id,provider" }
    );

    // Immediately crawl the user's entire Google Drive videos & images on connect
    await syncGoogleDriveGallery(userId).catch((err) => {
      console.error("Initial Google Drive crawl failed:", err);
    });

    const redirectResponse = clearStateCookie(
      NextResponse.redirect(`${appUrl}/connections?connected=google`)
    );
    pendingSessionCookies.forEach(({ name, value, options }) => {
      redirectResponse.cookies.set(name, value, options);
    });
    return redirectResponse;
  } catch (err) {
    const msg = encodeURIComponent(
      err instanceof Error ? err.message : "google_oauth_failed"
    );
    return clearStateCookie(
      NextResponse.redirect(`${appUrl}${errorRedirectPath}?error=${msg}`)
    );
  }
}
