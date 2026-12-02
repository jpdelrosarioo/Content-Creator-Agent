export type SocialPlatform =
  | "tiktok"
  | "instagram"
  | "youtube"
  | "facebook"
  | "twitter"
  | "linkedin";

export const ALL_PLATFORMS: SocialPlatform[] = [
  "tiktok",
  "instagram",
  "youtube",
  "facebook",
  "twitter",
  "linkedin",
];

export interface PlatformPayload {
  caption: string;
  title?: string; // Used for YouTube Shorts/Videos
  hashtags?: string[];
}

export type PlatformPayloadMap = Partial<Record<SocialPlatform, PlatformPayload>>;

export interface UserProfile {
  id: string;
  email: string;
  full_name: string | null;
  timezone: string;
  auto_post_enabled: boolean;
  morning_briefing_time: string | null;
  morning_briefing_enabled: boolean;
  last_interaction_id: string | null;
  created_at: string;
}

export interface BrandProfile {
  user_id: string;
  niche: string;
  tone_guidelines: string;
  default_language: string;
  signature_hashtags: string[];
  platform_rules: Record<SocialPlatform, string>;
  updated_at: string;
}

export interface MediaItem {
  id: string;
  user_id: string;
  gallery_number: number;
  source:
    | "google_drive"
    | "telegram_vault"
    | "google_photos"
    | "phone_gallery"
    | "telegram_upload";
  external_file_id: string | null;
  storage_path: string | null;
  public_url: string | null;
  thumbnail_url: string | null;
  file_name: string;
  mime_type: string;
  file_size_bytes: number | null;
  duration_sec: number | null;
  ai_summary: string | null;
  ai_tags?: string[];
  ai_mood?: string | null;
  ai_quality_score?: number | null;
  best_platforms?: SocialPlatform[];
  aspect_ratio?: string | null;
  is_archived?: boolean;
  posted_platforms: SocialPlatform[];
  created_at: string;
}

export interface PostDraft {
  id: string;
  user_id: string;
  media_item_id: string;
  platforms: SocialPlatform[];
  platform_payloads: PlatformPayloadMap;
  status:
    | "pending_approval"
    | "scheduled"
    | "publishing"
    | "published"
    | "failed"
    | "cancelled";
  scheduled_for: string | null;
  publish_results: Record<string, { ok: boolean; url?: string; error?: string }>;
  telegram_message_id: number | null;
  created_at: string;
  updated_at: string;
}

export interface Reminder {
  id: string;
  user_id: string;
  title: string;
  notes: string | null;
  remind_at: string;
  status: "pending" | "sent" | "cancelled";
  created_at: string;
}
