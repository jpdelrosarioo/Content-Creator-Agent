import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getGoogleAuthUrl } from "@/lib/google/oauth";
import {
  createSignedOAuthState,
  GOOGLE_OAUTH_STATE_COOKIE,
} from "@/lib/security";

export async function GET() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // If already signed in, connect Google Workspace to the current user;
  // otherwise run unified Google Sign-In + automatic Google Workspace connection.
  const stateSubject = user ? user.id : "login";
  const { nonce, cookieValue } = createSignedOAuthState(stateSubject);
  const authUrl = getGoogleAuthUrl(nonce);
  const response = NextResponse.redirect(authUrl);
  response.cookies.set(GOOGLE_OAUTH_STATE_COOKIE, cookieValue, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/api/oauth/google/callback",
    maxAge: 600,
  });
  return response;
}
