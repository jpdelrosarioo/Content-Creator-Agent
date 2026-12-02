import { google } from "googleapis";
import { createAdminClient } from "@/lib/supabase/admin";
import { decryptSecret, encryptSecret } from "@/lib/crypto";

export const GOOGLE_SCOPES = [
  "https://www.googleapis.com/auth/drive.readonly",
  "https://www.googleapis.com/auth/photospicker.mediaitems.readonly",
  "https://www.googleapis.com/auth/calendar.events",
  "https://www.googleapis.com/auth/userinfo.email",
  "https://www.googleapis.com/auth/userinfo.profile",
];

export function createGoogleOAuthClient() {
  return new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    process.env.GOOGLE_REDIRECT_URI
  );
}

export function getGoogleAuthUrl(state: string): string {
  const client = createGoogleOAuthClient();
  return client.generateAuthUrl({
    access_type: "offline",
    prompt: "consent",
    scope: GOOGLE_SCOPES,
    state,
  });
}

export async function getAuthorizedGoogleClient(userId: string) {
  const supabase = createAdminClient();
  const { data: conn, error } = await supabase
    .from("oauth_connections")
    .select("*")
    .eq("user_id", userId)
    .eq("provider", "google")
    .single();

  if (error || !conn || !conn.encrypted_access_token) {
    throw new Error(
      "Google account is not connected. Connect Google in the Web Dashboard (/connections)."
    );
  }

  const client = createGoogleOAuthClient();
  client.setCredentials({
    access_token: decryptSecret(conn.encrypted_access_token),
    refresh_token: conn.encrypted_refresh_token
      ? decryptSecret(conn.encrypted_refresh_token)
      : undefined,
    expiry_date: conn.expires_at
      ? new Date(conn.expires_at).getTime()
      : undefined,
  });

  client.on("tokens", async (tokens) => {
    const updates: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };
    if (tokens.access_token) {
      updates.encrypted_access_token = encryptSecret(tokens.access_token);
    }
    if (tokens.refresh_token) {
      updates.encrypted_refresh_token = encryptSecret(tokens.refresh_token);
    }
    if (tokens.expiry_date) {
      updates.expires_at = new Date(tokens.expiry_date).toISOString();
    }
    await supabase
      .from("oauth_connections")
      .update(updates)
      .eq("id", conn.id);
  });

  return { client, connection: conn };
}
