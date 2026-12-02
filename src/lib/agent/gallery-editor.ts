import sharp from "sharp";
import { createAdminClient } from "@/lib/supabase/admin";
import { downloadDriveFileBuffer } from "@/lib/google/drive";
import { isTrustedSupabaseMediaUrl } from "@/lib/security";
import type { MediaItem } from "@/types/database";

export type ImageEditPreset =
  | "original"
  | "instagram_square"
  | "instagram_portrait"
  | "tiktok_vertical"
  | "youtube_thumbnail";

export interface ImageEditOptions {
  preset?: ImageEditPreset;
  fit?: "cover" | "contain";
  brightness?: number; // 0.5 to 1.5 (1.0 = unchanged)
  saturation?: number; // 0 to 2.0 (1.0 = unchanged)
  sharpen?: boolean;
  grayscale?: boolean;
  rotate?: 0 | 90 | 180 | 270;
  captionOverlay?: string;
}

const PRESET_DIMENSIONS: Record<
  Exclude<ImageEditPreset, "original">,
  { width: number; height: number; aspectRatio: string }
> = {
  instagram_square: { width: 1080, height: 1080, aspectRatio: "1:1" },
  instagram_portrait: { width: 1080, height: 1350, aspectRatio: "4:5" },
  tiktok_vertical: { width: 1080, height: 1920, aspectRatio: "9:16" },
  youtube_thumbnail: { width: 1280, height: 720, aspectRatio: "16:9" },
};

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function wrapCaptionLines(text: string, maxCharsPerLine: number): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxCharsPerLine) {
      current += ` ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
    if (lines.length >= 3) break;
  }
  if (current && lines.length < 3) lines.push(current);
  return lines;
}

function buildCaptionOverlaySvg(
  width: number,
  height: number,
  text: string
): Buffer {
  const fontSize = Math.max(36, Math.min(68, Math.round(width * 0.052)));
  const maxChars = Math.max(14, Math.floor((width * 0.84) / (fontSize * 0.56)));
  const lines = wrapCaptionLines(text.slice(0, 120), maxChars);
  const lineHeight = Math.round(fontSize * 1.28);
  const boxPaddingY = Math.round(fontSize * 0.55);
  const boxHeight = lines.length * lineHeight + boxPaddingY * 2;
  const boxY = Math.round(height - boxHeight - Math.max(48, height * 0.06));
  const boxX = Math.round(width * 0.06);
  const boxWidth = Math.round(width * 0.88);

  const textElements = lines
    .map((line, i) => {
      const y = boxY + boxPaddingY + fontSize + i * lineHeight - Math.round(fontSize * 0.15);
      return `<text x="${Math.round(width / 2)}" y="${y}" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="${fontSize}" font-weight="700" fill="#FFFFFF">${escapeXml(line)}</text>`;
    })
    .join("");

  const svg = `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
    <rect x="${boxX}" y="${boxY}" width="${boxWidth}" height="${boxHeight}" rx="24" fill="rgba(0,0,0,0.68)" />
    ${textElements}
  </svg>`;

  return Buffer.from(svg, "utf8");
}

async function fetchMediaBuffer(
  userId: string,
  media: MediaItem
): Promise<Buffer | null> {
  const supabase = createAdminClient();

  if (media.storage_path) {
    const { data: blob } = await supabase.storage
      .from("media-vault")
      .download(media.storage_path);
    if (blob) return Buffer.from(await blob.arrayBuffer());
  }

  if (media.source === "google_drive" && media.external_file_id) {
    return downloadDriveFileBuffer(userId, media.external_file_id);
  }

  if (media.public_url && isTrustedSupabaseMediaUrl(media.public_url)) {
    const res = await fetch(media.public_url);
    if (res.ok) return Buffer.from(await res.arrayBuffer());
  }

  return null;
}

/**
 * Autonomously edits a gallery image (crop/resize for social presets, color/brightness,
 * rotate, sharpen, or burn in a hook caption banner) and saves it non-destructively as
 * a new numbered gallery item #N.
 */
export async function editGalleryImage(
  userId: string,
  media: MediaItem,
  options: ImageEditOptions
): Promise<{ item: MediaItem; appliedEdits: string[] }> {
  if (!media.mime_type.startsWith("image/")) {
    throw new Error(
      `Gallery item #${media.gallery_number} is a ${media.mime_type}, not an image. Image editing currently supports photos only.`
    );
  }

  const inputBuffer = await fetchMediaBuffer(userId, media);
  if (!inputBuffer) {
    throw new Error(
      `Could not download source bytes for gallery item #${media.gallery_number}.`
    );
  }

  const appliedEdits: string[] = [];
  let pipeline = sharp(inputBuffer).rotate(); // auto-orient EXIF first

  if (options.rotate && [90, 180, 270].includes(options.rotate)) {
    pipeline = pipeline.rotate(options.rotate);
    appliedEdits.push(`rotated ${options.rotate}°`);
  }

  let targetAspectRatio = media.aspect_ratio || null;
  const preset = options.preset || "original";
  if (preset !== "original" && PRESET_DIMENSIONS[preset]) {
    const dims = PRESET_DIMENSIONS[preset];
    targetAspectRatio = dims.aspectRatio;
    const fit = options.fit === "contain" ? "contain" : "cover";
    pipeline = pipeline.resize({
      width: dims.width,
      height: dims.height,
      fit,
      position: fit === "cover" ? sharp.strategy.attention : "center",
      background: { r: 18, g: 18, b: 20, alpha: 1 },
    });
    appliedEdits.push(`${preset} (${dims.width}x${dims.height}, ${fit})`);
  }

  const brightness =
    typeof options.brightness === "number"
      ? Math.max(0.5, Math.min(1.5, options.brightness))
      : undefined;
  const saturation =
    typeof options.saturation === "number"
      ? Math.max(0, Math.min(2, options.saturation))
      : undefined;

  if (brightness !== undefined || saturation !== undefined) {
    pipeline = pipeline.modulate({
      ...(brightness !== undefined ? { brightness } : {}),
      ...(saturation !== undefined ? { saturation } : {}),
    });
    if (brightness !== undefined) appliedEdits.push(`brightness ${brightness}`);
    if (saturation !== undefined) appliedEdits.push(`saturation ${saturation}`);
  }

  if (options.grayscale) {
    pipeline = pipeline.grayscale();
    appliedEdits.push("grayscale");
  }

  if (options.sharpen) {
    pipeline = pipeline.sharpen();
    appliedEdits.push("sharpened");
  }

  // Materialize intermediate buffer so we know exact final dimensions for text overlay
  let outputBuffer = await pipeline.jpeg({ quality: 92 }).toBuffer();

  if (options.captionOverlay && options.captionOverlay.trim()) {
    const meta = await sharp(outputBuffer).metadata();
    const w = meta.width || 1080;
    const h = meta.height || 1080;
    const svgOverlay = buildCaptionOverlaySvg(w, h, options.captionOverlay.trim());
    outputBuffer = await sharp(outputBuffer)
      .composite([{ input: svgOverlay, top: 0, left: 0 }])
      .jpeg({ quality: 92 })
      .toBuffer();
    appliedEdits.push(`text overlay "${options.captionOverlay.trim().slice(0, 40)}"`);
  }

  const supabase = createAdminClient();
  const { data: nextNum, error: numErr } = await supabase.rpc(
    "next_gallery_number",
    { p_user_id: userId }
  );
  if (numErr) throw numErr;

  const newGalleryNumber = nextNum as number;
  const storagePath = `${userId}/edited-${newGalleryNumber}.jpg`;

  const { error: uploadErr } = await supabase.storage
    .from("media-vault")
    .upload(storagePath, outputBuffer, {
      contentType: "image/jpeg",
      upsert: true,
    });
  if (uploadErr) throw uploadErr;

  const { data: urlData } = supabase.storage
    .from("media-vault")
    .getPublicUrl(storagePath);

  const baseName = media.file_name.replace(/\.[^.]+$/, "").slice(0, 120);
  const newFileName = `${baseName}-edited-${preset}.jpg`;
  const editSummary = `Edited version of #${media.gallery_number} (${appliedEdits.join(", ") || "enhanced"}). ${media.ai_summary || ""}`.trim();

  const insertPayload = {
    user_id: userId,
    gallery_number: newGalleryNumber,
    source: media.source,
    storage_path: storagePath,
    public_url: urlData.publicUrl,
    file_name: newFileName,
    mime_type: "image/jpeg",
    file_size_bytes: outputBuffer.length,
    ai_summary: editSummary,
    ai_tags: media.ai_tags || [],
    ai_mood: media.ai_mood || null,
    ai_quality_score: media.ai_quality_score ?? null,
    best_platforms: media.best_platforms || [],
    aspect_ratio: targetAspectRatio,
  };

  let { data: created, error: insertErr } = await supabase
    .from("media_items")
    .insert(insertPayload)
    .select("*")
    .single();

  // Graceful fallback if migration 0006 columns aren't applied yet
  if (insertErr) {
    const fallback = await supabase
      .from("media_items")
      .insert({
        user_id: userId,
        gallery_number: newGalleryNumber,
        source: media.source,
        storage_path: storagePath,
        public_url: urlData.publicUrl,
        file_name: newFileName,
        mime_type: "image/jpeg",
        file_size_bytes: outputBuffer.length,
        ai_summary: editSummary,
      })
      .select("*")
      .single();
    created = fallback.data;
    insertErr = fallback.error;
  }

  if (insertErr || !created) {
    throw insertErr || new Error("Failed to save edited image to gallery.");
  }

  return { item: created as MediaItem, appliedEdits };
}
