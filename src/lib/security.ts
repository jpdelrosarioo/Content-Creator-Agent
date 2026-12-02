import crypto from "crypto";

/**
 * Constant-time string comparison to prevent timing attacks on secrets/tokens.
 */
export function safeCompare(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) {
    // Run a dummy comparison so length mismatch doesn't short-circuit immediately
    crypto.timingSafeEqual(bufA, bufA);
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Sign an OAuth state cookie payload with HMAC-SHA256 using TOKEN_ENCRYPTION_KEY.
 */
function getStateSigningKey(): Buffer {
  const key = process.env.TOKEN_ENCRYPTION_KEY;
  if (!key || key.length < 32) {
    throw new Error("TOKEN_ENCRYPTION_KEY must be configured for OAuth state signing.");
  }
  return crypto.createHash("sha256").update(key, "utf8").digest();
}

export const GOOGLE_OAUTH_STATE_COOKIE = "google_oauth_state";

export function createSignedOAuthState(userId: string): {
  nonce: string;
  cookieValue: string;
} {
  const nonce = crypto.randomBytes(32).toString("hex");
  const issuedAt = Date.now().toString();
  const payload = `${nonce}.${userId}.${issuedAt}`;
  const sig = crypto
    .createHmac("sha256", getStateSigningKey())
    .update(payload)
    .digest("hex");
  return { nonce, cookieValue: `${payload}.${sig}` };
}

export function verifySignedOAuthState(
  cookieValue: string,
  expectedNonce: string,
  expectedUserId: string,
  maxAgeMs = 10 * 60 * 1000
): boolean {
  const parts = cookieValue.split(".");
  if (parts.length !== 4) return false;

  const [nonce, userId, issuedAtStr, sig] = parts;
  if (!nonce || !userId || !issuedAtStr || !sig) return false;

  const payload = `${nonce}.${userId}.${issuedAtStr}`;
  const expectedSig = crypto
    .createHmac("sha256", getStateSigningKey())
    .update(payload)
    .digest("hex");

  if (!safeCompare(sig, expectedSig)) return false;
  if (!safeCompare(nonce, expectedNonce)) return false;
  if (!safeCompare(userId, expectedUserId)) return false;

  const issuedAt = Number(issuedAtStr);
  if (!Number.isFinite(issuedAt) || Date.now() - issuedAt > maxAgeMs) {
    return false;
  }

  return true;
}

/**
 * Strict allowlist of safe media MIME types -> canonical file extensions.
 * Explicitly excludes image/svg+xml and HTML/script types to prevent Stored XSS.
 */
const ALLOWED_MEDIA_MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/heic": "heic",
  "image/heif": "heif",
  "video/mp4": "mp4",
  "video/quicktime": "mov",
  "video/webm": "webm",
  "video/mpeg": "mpeg",
  "video/x-msvideo": "avi",
  "video/3gpp": "3gp",
  "video/x-matroska": "mkv",
};

export const MAX_UPLOAD_BYTES = 100 * 1024 * 1024; // 100 MB

export function validateMediaMimeType(mimeType: string): {
  valid: boolean;
  normalizedMime: string;
  ext: string;
} {
  const normalizedMime = mimeType.split(";")[0].trim().toLowerCase();
  const ext = ALLOWED_MEDIA_MIME_TO_EXT[normalizedMime];
  if (!ext) {
    return { valid: false, normalizedMime, ext: "" };
  }
  return { valid: true, normalizedMime, ext };
}

/**
 * Basic magic-byte check to reject disguised HTML/SVG/script payloads.
 */
export function hasDisallowedActiveContentSignature(buffer: Buffer): boolean {
  const head = buffer.subarray(0, 512).toString("utf8").trimStart().toLowerCase();
  if (
    head.startsWith("<!doctype html") ||
    head.startsWith("<html") ||
    head.startsWith("<svg") ||
    head.startsWith("<?xml") ||
    head.startsWith("<script")
  ) {
    return true;
  }
  return false;
}

/**
 * Strict validation for Google Drive folder/file IDs to prevent Drive API query injection.
 */
export function isValidGoogleDriveId(id: string): boolean {
  return /^[a-zA-Z0-9_-]{1,128}$/.test(id);
}

/**
 * Strict validation for Google Photos Picker session IDs.
 */
export function isValidPhotosSessionId(id: string): boolean {
  return /^[a-zA-Z0-9_.:-]{1,256}$/.test(id);
}

/**
 * Validate that a URL is an HTTPS Google Photos media download URL before attaching OAuth Bearer tokens.
 */
export function isTrustedGooglePhotosUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    return (
      host === "googleusercontent.com" ||
      host.endsWith(".googleusercontent.com")
    );
  } catch {
    return false;
  }
}

/**
 * Validate that a public_url points strictly to this project's Supabase media-vault bucket (prevents SSRF).
 */
export function isTrustedSupabaseMediaUrl(rawUrl: string): boolean {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!supabaseUrl) return false;
  try {
    const allowed = new URL(supabaseUrl);
    const target = new URL(rawUrl);
    return (
      target.protocol === allowed.protocol &&
      target.origin === allowed.origin &&
      target.pathname.startsWith("/storage/v1/object/public/media-vault/")
    );
  } catch {
    return false;
  }
}
