import { GoogleGenAI } from "@google/genai";
import sharp from "sharp";
import { createAdminClient } from "@/lib/supabase/admin";
import { downloadDriveFileBuffer } from "@/lib/google/drive";
import {
  hasDisallowedActiveContentSignature,
  isTrustedSupabaseMediaUrl,
  MAX_UPLOAD_BYTES,
  validateMediaMimeType,
} from "@/lib/security";
import {
  ALL_PLATFORMS,
  type MediaItem,
  type SocialPlatform,
} from "@/types/database";

const PRIMARY_MODEL =
  process.env.GEMINI_VISION_MODEL ||
  process.env.GEMINI_MODEL ||
  "gemini-3.5-flash-lite";
const FALLBACK_MODELS = Array.from(
  new Set([
    PRIMARY_MODEL,
    "gemini-3.5-flash-lite",
    "gemini-4-hydrogen",
    "gemini-4-argon",
  ])
);

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY is not configured.");
  return new GoogleGenAI({ apiKey });
}

interface ParsedMediaAnalysis {
  summary: string;
  tags: string[];
  mood: string | null;
  qualityScore: number | null;
  bestPlatforms: SocialPlatform[];
}

function parseStructuredAnalysis(
  rawText: string,
  fallbackLabel: string
): ParsedMediaAnalysis {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  try {
    const parsed = JSON.parse(cleaned) as {
      summary?: unknown;
      tags?: unknown;
      mood?: unknown;
      quality_score?: unknown;
      best_platforms?: unknown;
    };

    const summary =
      typeof parsed.summary === "string" && parsed.summary.trim()
        ? parsed.summary.trim()
        : rawText.trim() || fallbackLabel;

    const tags = Array.isArray(parsed.tags)
      ? Array.from(
          new Set(
            parsed.tags
              .filter((t): t is string => typeof t === "string")
              .map((t) =>
                t
                  .trim()
                  .toLowerCase()
                  .replace(/^#/, "")
                  .replace(/[^a-z0-9\-_ ]+/g, "")
              )
              .filter(Boolean)
          )
        ).slice(0, 12)
      : [];

    const mood =
      typeof parsed.mood === "string" && parsed.mood.trim()
        ? parsed.mood.trim().toLowerCase().slice(0, 40)
        : null;

    const rawScore = Number(parsed.quality_score);
    const qualityScore =
      Number.isFinite(rawScore) && rawScore >= 1 && rawScore <= 10
        ? Math.round(rawScore)
        : null;

    const bestPlatforms = Array.isArray(parsed.best_platforms)
      ? parsed.best_platforms.filter((p): p is SocialPlatform =>
          ALL_PLATFORMS.includes(p as SocialPlatform)
        )
      : [];

    return { summary, tags, mood, qualityScore, bestPlatforms };
  } catch {
    return {
      summary: rawText.trim() || fallbackLabel,
      tags: [],
      mood: null,
      qualityScore: null,
      bestPlatforms: [],
    };
  }
}

async function detectImageAspectRatio(buffer: Buffer): Promise<string | null> {
  try {
    const meta = await sharp(buffer).metadata();
    const w = meta.width || 0;
    const h = meta.height || 0;
    if (!w || !h) return null;
    const r = w / h;
    if (Math.abs(r - 1) < 0.08) return "1:1";
    if (Math.abs(r - 0.8) < 0.08) return "4:5";
    if (Math.abs(r - 9 / 16) < 0.1) return "9:16";
    if (Math.abs(r - 16 / 9) < 0.12) return "16:9";
    return r > 1 ? "landscape" : "portrait";
  } catch {
    return null;
  }
}

export interface MediaAnalysisResult {
  summary: string;
  publicUrl: string | null;
  tags: string[];
  mood: string | null;
  qualityScore: number | null;
  bestPlatforms: SocialPlatform[];
  aspectRatio: string | null;
}

/**
 * Ensures a media item has a publicly accessible URL (for Late Social API)
 * and a cached Gemini multimodal summary + tags + mood + quality score + best platforms.
 */
export async function ensureMediaAnalyzed(
  userId: string,
  media: MediaItem,
  options?: { forceReanalyze?: boolean }
): Promise<MediaAnalysisResult> {
  const supabase = createAdminClient();
  let publicUrl = media.public_url;

  const hasRichMetadata =
    Boolean(media.ai_summary) &&
    (Boolean(media.ai_quality_score) || (media.ai_tags?.length ?? 0) > 0);

  if (!options?.forceReanalyze && hasRichMetadata && publicUrl) {
    return {
      summary: media.ai_summary!,
      publicUrl,
      tags: media.ai_tags || [],
      mood: media.ai_mood || null,
      qualityScore: media.ai_quality_score ?? null,
      bestPlatforms: media.best_platforms || [],
      aspectRatio: media.aspect_ratio || null,
    };
  }

  let buffer: Buffer | null = null;
  let uploadPromise: Promise<void> | null = null;

  if (media.source === "google_drive" && media.external_file_id) {
    buffer = await downloadDriveFileBuffer(userId, media.external_file_id);

    const mimeCheck = validateMediaMimeType(media.mime_type);
    if (
      !publicUrl &&
      mimeCheck.valid &&
      buffer.length <= MAX_UPLOAD_BYTES &&
      !hasDisallowedActiveContentSignature(buffer)
    ) {
      const storagePath = `${userId}/drive-${media.gallery_number}.${mimeCheck.ext}`;
      const uploadBuffer = buffer;
      uploadPromise = (async () => {
        const { error: uploadErr } = await supabase.storage
          .from("media-vault")
          .upload(storagePath, uploadBuffer, {
            contentType: mimeCheck.normalizedMime,
            upsert: true,
          });
        if (!uploadErr) {
          const { data: urlData } = supabase.storage
            .from("media-vault")
            .getPublicUrl(storagePath);
          publicUrl = urlData.publicUrl;
          await supabase
            .from("media_items")
            .update({ storage_path: storagePath, public_url: publicUrl })
            .eq("id", media.id)
            .eq("user_id", userId);
        }
      })();
    }
  } else if (media.storage_path) {
    const { data: blob } = await supabase.storage
      .from("media-vault")
      .download(media.storage_path);
    if (blob) {
      buffer = Buffer.from(await blob.arrayBuffer());
    }
  } else if (publicUrl && isTrustedSupabaseMediaUrl(publicUrl)) {
    const res = await fetch(publicUrl);
    if (res.ok) {
      buffer = Buffer.from(await res.arrayBuffer());
    }
  }

  if (!options?.forceReanalyze && hasRichMetadata) {
    if (uploadPromise) await uploadPromise;
    return {
      summary: media.ai_summary!,
      publicUrl,
      tags: media.ai_tags || [],
      mood: media.ai_mood || null,
      qualityScore: media.ai_quality_score ?? null,
      bestPlatforms: media.best_platforms || [],
      aspectRatio: media.aspect_ratio || null,
    };
  }

  if (!buffer) {
    if (uploadPromise) await uploadPromise;
    return {
      summary:
        media.ai_summary ||
        `Media #${media.gallery_number} (${media.file_name}, ${media.mime_type}). Unable to download file bytes for deep analysis.`,
      publicUrl,
      tags: media.ai_tags || [],
      mood: media.ai_mood || null,
      qualityScore: media.ai_quality_score ?? null,
      bestPlatforms: media.best_platforms || [],
      aspectRatio: media.aspect_ratio || null,
    };
  }

  const ai = getGeminiClient();
  const isVideo = media.mime_type.startsWith("video/");
  const isImage = media.mime_type.startsWith("image/");
  const aspectRatio = isImage
    ? await detectImageAspectRatio(buffer)
    : media.aspect_ratio || null;

  const contentType = isVideo ? "video" : isImage ? "image" : "document";
  const base64Data = buffer.toString("base64");

  let interaction;
  let lastErr: unknown;
  for (const model of FALLBACK_MODELS) {
    try {
      interaction = await ai.interactions.create({
        model,
        store: false,
        input: [
          {
            type: "user_input",
            content: [
              {
                type: "text",
                text: [
                  "Analyze this creator media thoroughly for autonomous gallery browsing and social media captioning.",
                  "Return ONLY valid JSON with these exact keys (no markdown fences):",
                  "{",
                  '  "summary": "Concise under-150-word description of visuals, any spoken dialogue/audio cues, mood, and 3 strong hook angles",',
                  '  "tags": ["5 to 10 lowercase searchable topic/object/setting tags"],',
                  '  "mood": "1-2 word vibe like energetic, cinematic, funny, calm, educational",',
                  '  "quality_score": 8,',
                  '  "best_platforms": ["tiktok", "instagram"]',
                  "}",
                  "Allowed best_platforms values: tiktok, instagram, youtube, facebook, twitter, linkedin.",
                  "quality_score must be an integer 1-10 rating visual/hook strength for social posting.",
                ].join("\n"),
              },
              {
                type: contentType,
                data: base64Data,
                mime_type: media.mime_type,
              },
            ],
          },
        ] as never,
      });
      break;
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      if (
        !msg.includes("503") &&
        !msg.includes("429") &&
        !msg.includes("UNAVAILABLE") &&
        !msg.includes("high demand")
      ) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 250));
    }
  }
  if (!interaction) throw lastErr;

  const fallbackLabel = `Media #${media.gallery_number} (${media.file_name})`;
  const parsed = parseStructuredAnalysis(
    interaction.output_text || "",
    fallbackLabel
  );

  // Update rich metadata; fall back to ai_summary-only if migration 0006 hasn't been applied yet
  const richUpdate = supabase
    .from("media_items")
    .update({
      ai_summary: parsed.summary,
      ai_tags: parsed.tags,
      ai_mood: parsed.mood,
      ai_quality_score: parsed.qualityScore,
      best_platforms: parsed.bestPlatforms,
      aspect_ratio: aspectRatio,
    })
    .eq("id", media.id)
    .then(async ({ error }) => {
      if (error) {
        await supabase
          .from("media_items")
          .update({ ai_summary: parsed.summary })
          .eq("id", media.id);
      }
    });

  await Promise.all([richUpdate, uploadPromise ?? Promise.resolve()]);

  return {
    summary: parsed.summary,
    publicUrl,
    tags: parsed.tags,
    mood: parsed.mood,
    qualityScore: parsed.qualityScore,
    bestPlatforms: parsed.bestPlatforms,
    aspectRatio,
  };
}

/**
 * Autonomously scans and indexes unanalyzed gallery items (up to `limit`).
 */
export async function analyzeUnindexedGalleryItems(
  userId: string,
  limit = 5
): Promise<
  Array<{
    galleryNumber: number;
    fileName: string;
    mimeType: string;
    summary: string;
    tags: string[];
    mood: string | null;
    qualityScore: number | null;
    bestPlatforms: SocialPlatform[];
  }>
> {
  const supabase = createAdminClient();
  const safeLimit = Math.max(1, Math.min(10, limit));

  const { data: items } = await supabase
    .from("media_items")
    .select("*")
    .eq("user_id", userId)
    .is("ai_summary", null)
    .order("gallery_number", { ascending: false })
    .limit(safeLimit);

  const results: Array<{
    galleryNumber: number;
    fileName: string;
    mimeType: string;
    summary: string;
    tags: string[];
    mood: string | null;
    qualityScore: number | null;
    bestPlatforms: SocialPlatform[];
  }> = [];

  for (const row of (items || []) as MediaItem[]) {
    if (row.is_archived) continue;
    try {
      const analysis = await ensureMediaAnalyzed(userId, row);
      results.push({
        galleryNumber: row.gallery_number,
        fileName: row.file_name,
        mimeType: row.mime_type,
        summary: analysis.summary,
        tags: analysis.tags,
        mood: analysis.mood,
        qualityScore: analysis.qualityScore,
        bestPlatforms: analysis.bestPlatforms,
      });
    } catch {
      // Continue indexing other items even if one fails
    }
  }

  return results;
}
