import crypto from "crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { decryptSecret, encryptSecret } from "@/lib/crypto";

interface XOAuth1Credentials {
  apiKey: string;
  apiSecret: string;
  accessToken: string;
  accessTokenSecret: string;
}

interface XOAuth2Credentials {
  clientId: string;
  clientSecret: string;
  accessToken: string;
  refreshToken: string;
}

// In-memory cache of latest rotated OAuth 2.0 tokens (backed by Supabase oauth_connections)
let cachedOAuth2: { accessToken: string; refreshToken: string; expiresAt?: number } | null =
  null;

export function clearCachedXOAuth2Tokens(): void {
  cachedOAuth2 = null;
}

function getXOAuth2Credentials(): XOAuth2Credentials | null {
  const clientId = process.env.X_CLIENT_ID?.trim() || "";
  const clientSecret = process.env.X_CLIENT_SECRET?.trim() || "";
  const accessToken =
    cachedOAuth2?.accessToken || process.env.X_OAUTH2_ACCESS_TOKEN?.trim() || "";
  const refreshToken =
    cachedOAuth2?.refreshToken || process.env.X_OAUTH2_REFRESH_TOKEN?.trim() || "";

  // Enabled if an OAuth 2.0 access token is present OR clientId+clientSecret are configured
  // (tokens stored in Supabase oauth_connections via /api/oauth/x)
  if (!accessToken && !(clientId && clientSecret)) {
    return null;
  }
  return { clientId, clientSecret, accessToken, refreshToken };
}

function getXOAuth1Credentials(): XOAuth1Credentials | null {
  const apiKey = process.env.X_API_KEY?.trim();
  const apiSecret = process.env.X_API_SECRET?.trim();
  const accessToken = process.env.X_ACCESS_TOKEN?.trim();
  const accessTokenSecret = process.env.X_ACCESS_TOKEN_SECRET?.trim();

  if (!apiKey || !apiSecret || !accessToken || !accessTokenSecret) {
    return null;
  }
  return { apiKey, apiSecret, accessToken, accessTokenSecret };
}

export function isDirectXConfigured(): boolean {
  return getXOAuth2Credentials() !== null || getXOAuth1Credentials() !== null;
}

async function loadPersistedOAuth2Tokens(
  userId?: string
): Promise<{ accessToken: string; refreshToken: string } | null> {
  if (cachedOAuth2?.accessToken && cachedOAuth2?.refreshToken) {
    return cachedOAuth2;
  }
  if (userId) {
    try {
      const supabase = createAdminClient();
      const { data } = await supabase
        .from("oauth_connections")
        .select("metadata")
        .eq("user_id", userId)
        .eq("provider", "late_social")
        .maybeSingle();

      const xMeta = (
        data?.metadata as {
          x_oauth2?: {
            encrypted_access_token?: string;
            encrypted_refresh_token?: string | null;
          };
        } | null
      )?.x_oauth2;

      if (xMeta?.encrypted_access_token) {
        cachedOAuth2 = {
          accessToken: decryptSecret(xMeta.encrypted_access_token),
          refreshToken: xMeta.encrypted_refresh_token
            ? decryptSecret(xMeta.encrypted_refresh_token)
            : "",
        };
        return cachedOAuth2;
      }
    } catch {
      // Fall back to env vars if DB lookup fails
    }
  }
  const envCreds = getXOAuth2Credentials();
  if (!envCreds || (!envCreds.accessToken && !envCreds.refreshToken)) {
    return null;
  }
  return {
    accessToken: envCreds.accessToken,
    refreshToken: envCreds.refreshToken,
  };
}

async function persistOAuth2Tokens(
  tokens: { accessToken: string; refreshToken: string },
  userId?: string
): Promise<void> {
  cachedOAuth2 = tokens;
  if (!userId) return;
  try {
    const supabase = createAdminClient();
    const { data: existingLate } = await supabase
      .from("oauth_connections")
      .select("external_account_id, metadata")
      .eq("user_id", userId)
      .eq("provider", "late_social")
      .maybeSingle();

    const prevMeta =
      (existingLate?.metadata as Record<string, unknown> | null) || {};
    const prevX = (prevMeta.x_oauth2 as Record<string, unknown> | null) || {};

    await supabase.from("oauth_connections").upsert(
      {
        user_id: userId,
        provider: "late_social",
        external_account_id: existingLate?.external_account_id || null,
        metadata: {
          ...prevMeta,
          x_oauth2: {
            ...prevX,
            encrypted_access_token: encryptSecret(tokens.accessToken),
            encrypted_refresh_token: tokens.refreshToken
              ? encryptSecret(tokens.refreshToken)
              : null,
            updated_at: new Date().toISOString(),
          },
        },
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id,provider" }
    );
  } catch {
    // Non-fatal: in-memory cache still holds latest rotated tokens
  }
}

async function refreshXOAuth2Token(
  creds: XOAuth2Credentials,
  userId?: string
): Promise<string> {
  if (!creds.refreshToken || !creds.clientId || !creds.clientSecret) {
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
    throw new Error(
      `X OAuth 2.0 is not authorized yet. Open ${appUrl}/api/oauth/x in your browser to connect X with media.write.`
    );
  }

  const basicAuth = Buffer.from(`${creds.clientId}:${creds.clientSecret}`).toString(
    "base64"
  );
  const res = await fetch("https://api.x.com/2/oauth2/token", {
    method: "POST",
    headers: {
      Authorization: `Basic ${basicAuth}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: creds.refreshToken,
      client_id: creds.clientId,
    }).toString(),
  });

  const text = await res.text();
  if (!res.ok) {
    throw new Error(`X OAuth 2.0 token refresh failed (${res.status}): ${text}`);
  }

  const json = JSON.parse(text) as {
    access_token?: string;
    refresh_token?: string;
  };
  if (!json.access_token) {
    throw new Error("X OAuth 2.0 refresh response missing access_token.");
  }

  await persistOAuth2Tokens(
    {
      accessToken: json.access_token,
      refreshToken: json.refresh_token || creds.refreshToken,
    },
    userId
  );

  return json.access_token;
}

async function uploadMediaOAuth2(
  mediaUrl: string,
  mediaType: "image" | "video",
  accessToken: string
): Promise<string> {
  const mediaRes = await fetch(mediaUrl);
  if (!mediaRes.ok) {
    throw new Error(`Failed to fetch media for X upload (${mediaRes.status}).`);
  }
  const buffer = Buffer.from(await mediaRes.arrayBuffer());
  const contentType =
    (mediaRes.headers.get("content-type") ||
      (mediaType === "video" ? "video/mp4" : "image/jpeg"))
      .split(";")[0]
      .trim();

  const mediaCategory = mediaType === "video" ? "tweet_video" : "tweet_image";

  // X API v2 Media Upload endpoint (supports OAuth 2.0 User Context)
  const form = new FormData();
  form.append("media", new Blob([buffer], { type: contentType }), "media");
  form.append("media_category", mediaCategory);
  form.append("media_type", contentType);

  const res = await fetch("https://api.x.com/2/media/upload", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
    body: form,
  });

  const text = await res.text();
  if (!res.ok) {
    throw new Error(`X v2 media upload failed (${res.status}): ${text}`);
  }

  const json = JSON.parse(text) as {
    data?: { id?: string };
    media_id_string?: string;
  };
  const mediaId = json.data?.id || json.media_id_string;
  if (!mediaId) {
    throw new Error(`X v2 media upload did not return a media id: ${text}`);
  }
  return mediaId;
}

async function publishWithOAuth2(params: {
  text: string;
  mediaUrl?: string;
  mediaType?: "image" | "video";
  userId?: string;
}): Promise<{ ok: boolean; url?: string; error?: string }> {
  const baseCreds = getXOAuth2Credentials();
  if (!baseCreds) {
    return { ok: false, error: "X OAuth 2.0 credentials are not configured." };
  }

  const stored = await loadPersistedOAuth2Tokens(params.userId);
  const creds: XOAuth2Credentials = {
    clientId: baseCreds.clientId,
    clientSecret: baseCreds.clientSecret,
    accessToken: stored?.accessToken || baseCreds.accessToken,
    refreshToken: stored?.refreshToken || baseCreds.refreshToken,
  };

  const attemptPublish = async (accessToken: string) => {
    let mediaId: string | undefined;
    if (params.mediaUrl && params.mediaType) {
      mediaId = await uploadMediaOAuth2(
        params.mediaUrl,
        params.mediaType,
        accessToken
      );
    }

    const body: Record<string, unknown> = {
      text: params.text.slice(0, 280),
    };
    if (mediaId) {
      body.media = { media_ids: [mediaId] };
    }

    const res = await fetch("https://api.x.com/2/tweets", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });

    const raw = await res.text();
    return { status: res.status, ok: res.ok, raw };
  };

  try {
    let token = creds.accessToken;
    if (!token) {
      token = await refreshXOAuth2Token(creds, params.userId);
    }

    let firstErr: unknown = null;
    try {
      const res = await attemptPublish(token);
      if (res.ok) {
        const parsed = JSON.parse(res.raw) as { data?: { id?: string } };
        const tweetId = parsed.data?.id;
        return {
          ok: true,
          url: tweetId ? `https://x.com/i/web/status/${tweetId}` : undefined,
        };
      }
      if (res.status !== 401) {
        return { ok: false, error: `X API error (${res.status}): ${res.raw}` };
      }
    } catch (err) {
      firstErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      if (!msg.includes("(401)") && !msg.includes("Unauthorized")) {
        throw err;
      }
    }

    // Access token expired (401) — refresh automatically and retry once
    const freshToken = await refreshXOAuth2Token(creds, params.userId);
    const retryRes = await attemptPublish(freshToken);
    if (!retryRes.ok) {
      return {
        ok: false,
        error: `X API error (${retryRes.status}): ${retryRes.raw}`,
      };
    }

    const parsed = JSON.parse(retryRes.raw) as { data?: { id?: string } };
    const tweetId = parsed.data?.id;
    return {
      ok: true,
      url: tweetId ? `https://x.com/i/web/status/${tweetId}` : undefined,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Unknown direct X publish error",
    };
  }
}

// --- Legacy OAuth 1.0a support (for apps created before Dec 1, 2026) ---

function percentEncode(str: string): string {
  return encodeURIComponent(str).replace(
    /[!'()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`
  );
}

function buildOAuth1Header(
  method: string,
  rawUrl: string,
  creds: XOAuth1Credentials,
  extraParams: Record<string, string> = {}
): string {
  const parsedUrl = new URL(rawUrl);
  const baseUrl = `${parsedUrl.origin}${parsedUrl.pathname}`;

  const oauthParams: Record<string, string> = {
    oauth_consumer_key: creds.apiKey,
    oauth_nonce: crypto.randomBytes(16).toString("hex"),
    oauth_signature_method: "HMAC-SHA1",
    oauth_timestamp: Math.floor(Date.now() / 1000).toString(),
    oauth_token: creds.accessToken,
    oauth_version: "1.0",
  };

  const allParams: Array<[string, string]> = [];
  parsedUrl.searchParams.forEach((v, k) => allParams.push([k, v]));
  for (const [k, v] of Object.entries(extraParams)) {
    allParams.push([k, v]);
  }
  for (const [k, v] of Object.entries(oauthParams)) {
    allParams.push([k, v]);
  }

  const normalizedParams = allParams
    .map(([k, v]) => [percentEncode(k), percentEncode(v)] as const)
    .sort(([ak, av], [bk, bv]) =>
      ak === bk ? av.localeCompare(bv) : ak.localeCompare(bk)
    )
    .map(([k, v]) => `${k}=${v}`)
    .join("&");

  const signatureBase = [
    method.toUpperCase(),
    percentEncode(baseUrl),
    percentEncode(normalizedParams),
  ].join("&");

  const signingKey = `${percentEncode(creds.apiSecret)}&${percentEncode(creds.accessTokenSecret)}`;
  const signature = crypto
    .createHmac("sha1", signingKey)
    .update(signatureBase)
    .digest("base64");

  oauthParams.oauth_signature = signature;

  const headerParts = Object.keys(oauthParams)
    .sort()
    .map((k) => `${percentEncode(k)}="${percentEncode(oauthParams[k])}"`)
    .join(", ");

  return `OAuth ${headerParts}`;
}

async function uploadMediaOAuth1(
  mediaUrl: string,
  mediaType: "image" | "video",
  creds: XOAuth1Credentials
): Promise<string> {
  const mediaRes = await fetch(mediaUrl);
  if (!mediaRes.ok) {
    throw new Error(`Failed to fetch media for X upload (${mediaRes.status}).`);
  }
  const buffer = Buffer.from(await mediaRes.arrayBuffer());
  const contentType =
    mediaRes.headers.get("content-type") ||
    (mediaType === "video" ? "video/mp4" : "image/jpeg");

  const uploadUrl = "https://upload.twitter.com/1.1/media/upload.json";

  if (mediaType === "image" && buffer.length <= 5 * 1024 * 1024) {
    const form = new FormData();
    form.append("media", new Blob([buffer], { type: contentType }), "media");

    const res = await fetch(uploadUrl, {
      method: "POST",
      headers: {
        Authorization: buildOAuth1Header("POST", uploadUrl, creds),
      },
      body: form,
    });
    const text = await res.text();
    if (!res.ok) {
      throw new Error(`X media upload failed (${res.status}): ${text}`);
    }
    const json = JSON.parse(text) as { media_id_string?: string };
    if (!json.media_id_string) {
      throw new Error("X media upload did not return media_id_string.");
    }
    return json.media_id_string;
  }

  const initParams: Record<string, string> = {
    command: "INIT",
    total_bytes: String(buffer.length),
    media_type: contentType.split(";")[0].trim(),
    ...(mediaType === "video" ? { media_category: "tweet_video" } : {}),
  };
  const initRes = await fetch(uploadUrl, {
    method: "POST",
    headers: {
      Authorization: buildOAuth1Header("POST", uploadUrl, creds, initParams),
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams(initParams).toString(),
  });
  const initText = await initRes.text();
  if (!initRes.ok) {
    throw new Error(`X media INIT failed (${initRes.status}): ${initText}`);
  }
  const { media_id_string: mediaId } = JSON.parse(initText) as {
    media_id_string?: string;
  };
  if (!mediaId) {
    throw new Error("X media INIT did not return media_id_string.");
  }

  const chunkSize = 4 * 1024 * 1024;
  let segmentIndex = 0;
  for (let offset = 0; offset < buffer.length; offset += chunkSize) {
    const chunk = buffer.subarray(
      offset,
      Math.min(offset + chunkSize, buffer.length)
    );
    const form = new FormData();
    form.append("command", "APPEND");
    form.append("media_id", mediaId);
    form.append("segment_index", String(segmentIndex));
    form.append(
      "media",
      new Blob([chunk], { type: "application/octet-stream" }),
      "chunk"
    );

    const appendRes = await fetch(uploadUrl, {
      method: "POST",
      headers: {
        Authorization: buildOAuth1Header("POST", uploadUrl, creds),
      },
      body: form,
    });
    if (!appendRes.ok) {
      const appendText = await appendRes.text();
      throw new Error(
        `X media APPEND failed (${appendRes.status}): ${appendText}`
      );
    }
    segmentIndex++;
  }

  const finalizeParams = {
    command: "FINALIZE",
    media_id: mediaId,
  };
  const finRes = await fetch(uploadUrl, {
    method: "POST",
    headers: {
      Authorization: buildOAuth1Header("POST", uploadUrl, creds, finalizeParams),
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams(finalizeParams).toString(),
  });
  const finText = await finRes.text();
  if (!finRes.ok) {
    throw new Error(`X media FINALIZE failed (${finRes.status}): ${finText}`);
  }

  let finJson = JSON.parse(finText) as {
    processing_info?: {
      state?: string;
      check_after_secs?: number;
      error?: { message?: string };
    };
  };

  for (let attempt = 0; attempt < 15; attempt++) {
    const state = finJson.processing_info?.state;
    if (!state || state === "succeeded") break;
    if (state === "failed") {
      throw new Error(
        `X media processing failed: ${finJson.processing_info?.error?.message || "Unknown error"}`
      );
    }
    const waitMs = Math.min(
      (finJson.processing_info?.check_after_secs || 2) * 1000,
      5000
    );
    await new Promise((r) => setTimeout(r, waitMs));

    const statusUrl = `${uploadUrl}?command=STATUS&media_id=${encodeURIComponent(mediaId)}`;
    const statusRes = await fetch(statusUrl, {
      method: "GET",
      headers: {
        Authorization: buildOAuth1Header("GET", statusUrl, creds),
      },
    });
    if (!statusRes.ok) break;
    finJson = (await statusRes.json()) as typeof finJson;
  }

  return mediaId;
}

export async function publishDirectToX(params: {
  text: string;
  mediaUrl?: string;
  mediaType?: "image" | "video";
  userId?: string;
}): Promise<{ ok: boolean; url?: string; error?: string }> {
  // Prefer OAuth 2.0 User Context (required for apps created on/after Dec 1, 2026)
  if (getXOAuth2Credentials()) {
    return publishWithOAuth2(params);
  }

  const creds = getXOAuth1Credentials();
  if (!creds) {
    return {
      ok: false,
      error: "Direct X API credentials are not configured.",
    };
  }

  try {
    let mediaId: string | undefined;
    if (params.mediaUrl && params.mediaType) {
      mediaId = await uploadMediaOAuth1(params.mediaUrl, params.mediaType, creds);
    }

    const tweetUrl = "https://api.x.com/2/tweets";
    const body: Record<string, unknown> = {
      text: params.text.slice(0, 280),
    };
    if (mediaId) {
      body.media = { media_ids: [mediaId] };
    }

    const res = await fetch(tweetUrl, {
      method: "POST",
      headers: {
        Authorization: buildOAuth1Header("POST", tweetUrl, creds),
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });

    const raw = await res.text();
    if (!res.ok) {
      return {
        ok: false,
        error: `X API error (${res.status}): ${raw}`,
      };
    }

    const parsed = JSON.parse(raw) as { data?: { id?: string } };
    const tweetId = parsed.data?.id;
    return {
      ok: true,
      url: tweetId ? `https://x.com/i/web/status/${tweetId}` : undefined,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Unknown direct X publish error",
    };
  }
}
