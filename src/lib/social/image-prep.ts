import sharp from "sharp";
import { createAdminClient } from "@/lib/supabase/admin";

const IG_MIN_RATIO = 0.8; // 4:5 portrait
const IG_MAX_RATIO = 1.91; // 1.91:1 landscape
const IG_CANVAS_SIZE = 1080;
const IG_INNER_MAX = 960;

/**
 * Checks an image's dimensions for Instagram feed compatibility (0.8 to 1.91 aspect ratio).
 * If out of range (e.g., a wide banner or ultra-tall screenshot), centers it cleanly on a
 * 1080x1080 square canvas matching the image's corner background color and uploads it to Supabase Storage.
 */
export async function prepareInstagramImageIfNeeded(
  userId: string,
  mediaUrl: string
): Promise<string> {
  try {
    const res = await fetch(mediaUrl);
    if (!res.ok) return mediaUrl;

    const buffer = Buffer.from(await res.arrayBuffer());
    const meta = await sharp(buffer).metadata();
    const width = meta.width || 0;
    const height = meta.height || 0;

    if (!width || !height) return mediaUrl;

    const ratio = width / height;
    if (ratio >= IG_MIN_RATIO && ratio <= IG_MAX_RATIO && width >= 320) {
      return mediaUrl;
    }

    // Sample top-left pixel for a seamless background color (default white if transparent)
    let bg = { r: 255, g: 255, b: 255, alpha: 1 };
    try {
      const { data: px, info } = await sharp(buffer)
        .ensureAlpha()
        .extract({ left: 0, top: 0, width: 1, height: 1 })
        .raw()
        .toBuffer({ resolveWithObject: true });

      if (info.channels >= 4 && px[3] > 200) {
        bg = { r: px[0], g: px[1], b: px[2], alpha: 1 };
      }
    } catch {
      // Keep default white background
    }

    const resizedInner = await sharp(buffer)
      .resize({
        width: IG_INNER_MAX,
        height: IG_INNER_MAX,
        fit: "inside",
        withoutEnlargement: false,
      })
      .toBuffer();

    const squaredJpeg = await sharp({
      create: {
        width: IG_CANVAS_SIZE,
        height: IG_CANVAS_SIZE,
        channels: 4,
        background: bg,
      },
    })
      .composite([{ input: resizedInner, gravity: "center" }])
      .jpeg({ quality: 92 })
      .toBuffer();

    const supabase = createAdminClient();
    const storagePath = `${userId}/ig-fitted-${Date.now()}.jpg`;
    const { error: uploadErr } = await supabase.storage
      .from("media-vault")
      .upload(storagePath, squaredJpeg, {
        contentType: "image/jpeg",
        upsert: true,
      });

    if (uploadErr) {
      return mediaUrl;
    }

    const { data: urlData } = supabase.storage
      .from("media-vault")
      .getPublicUrl(storagePath);

    return urlData.publicUrl || mediaUrl;
  } catch {
    return mediaUrl;
  }
}
