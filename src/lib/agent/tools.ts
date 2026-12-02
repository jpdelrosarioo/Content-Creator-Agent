import { createAdminClient } from "@/lib/supabase/admin";
import {
  analyzeUnindexedGalleryItems,
  ensureMediaAnalyzed,
} from "@/lib/agent/media-analyzer";
import {
  editGalleryImage,
  type ImageEditPreset,
} from "@/lib/agent/gallery-editor";
import { searchMediaVault } from "@/lib/gallery/vault-search";
import { getSocialPublisher } from "@/lib/social/late-adapter";
import { isDirectXConfigured } from "@/lib/social/x-direct-adapter";
import {
  createCalendarEvent,
  deleteCalendarEvent,
  listCalendarEvents,
} from "@/lib/google/calendar";
import type {
  MediaItem,
  PlatformPayloadMap,
  PostDraft,
  SocialPlatform,
} from "@/types/database";

export interface OutgoingMediaAttachment {
  galleryNumber: number;
  fileName: string;
  mimeType: string;
  publicUrl: string;
  caption?: string;
}

export interface AgentToolContext {
  userId: string;
  timezone: string;
  autoPostEnabled: boolean;
  isBackgroundRoutine?: boolean;
  createdDrafts: PostDraft[];
  mediaToSend: OutgoingMediaAttachment[];
}

export const AGENT_TOOL_DECLARATIONS = [
  {
    type: "function" as const,
    name: "list_gallery_items",
    description:
      "List the creator's numbered gallery items (#1, #2, #3...) from Phone Gallery, Google Photos, Google Drive, and Telegram Chat Vault.",
    parameters: {
      type: "object",
      properties: {
        limit: {
          type: "number",
          description: "Maximum number of items to return (default 10).",
        },
        filter: {
          type: "string",
          enum: ["all", "unposted"],
          description: "Return all items or only unposted items.",
        },
      },
    },
  },
  {
    type: "function" as const,
    name: "inspect_gallery_item",
    description:
      "Inspect a specific gallery video or photo by its gallery number (#1, #2, #3...) using multimodal AI analysis so you know what is inside the video before writing captions.",
    parameters: {
      type: "object",
      properties: {
        gallery_number: {
          type: "number",
          description: "The gallery item number (e.g., 3 for Video #3).",
        },
      },
      required: ["gallery_number"],
    },
  },
  {
    type: "function" as const,
    name: "search_gallery",
    description:
      "Autonomously browse, search, and rank the creator's entire gallery by topic/keyword, media type (video/image), unposted status, best platform fit, or highest AI quality score. Use this whenever the creator asks to find, pick, or browse media without giving an exact #N.",
    parameters: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description:
            "Optional keyword/topic/mood to search across summaries, tags, moods, and filenames (e.g. 'gym', 'travel', 'funny', 'coffee').",
        },
        media_type: {
          type: "string",
          enum: ["all", "video", "image"],
          description: "Filter by videos, images, or all (default 'all').",
        },
        source: {
          type: "string",
          enum: [
            "all",
            "phone_gallery",
            "telegram_upload",
            "google_photos",
            "google_drive",
            "telegram_vault",
          ],
          description:
            "Optional Media Source filter ('phone_gallery' for /gallery or Share Sheet phone uploads, 'telegram_upload' for photos/videos sent directly in Telegram chat, 'google_photos', 'google_drive', or 'all').",
        },
        only_unposted: {
          type: "boolean",
          description: "If true, only return items that have not been posted yet.",
        },
        platform: {
          type: "string",
          enum: [
            "tiktok",
            "instagram",
            "youtube",
            "facebook",
            "twitter",
            "linkedin",
          ],
          description:
            "Optional platform to match against AI-recommended best_platforms.",
        },
        min_score: {
          type: "number",
          description: "Minimum AI quality score (1-10) to include.",
        },
        sort_by: {
          type: "string",
          enum: ["newest", "best_score", "oldest"],
          description:
            "Sort order: 'best_score' ranks highest-quality viral candidates first; 'newest' (default) shows latest.",
        },
        date_from: {
          type: "string",
          description:
            "Optional inclusive start date filter in YYYY-MM-DD (in the creator's local timezone), e.g. '2026-12-01'. Use when the creator asks for media from a specific date or date range.",
        },
        date_to: {
          type: "string",
          description:
            "Optional inclusive end date filter in YYYY-MM-DD (in the creator's local timezone), e.g. '2026-12-02'.",
        },
        limit: {
          type: "number",
          description: "Max items to return (default 10, max 25).",
        },
      },
    },
  },
  {
    type: "function" as const,
    name: "scan_and_index_gallery",
    description:
      "Autonomously crawl and analyze unindexed photos/videos in the gallery with multimodal AI to generate summaries, searchable tags, mood, 1-10 quality scores, and best platforms. Call this if search_gallery reports unindexed items or the creator asks you to scan/organize their gallery.",
    parameters: {
      type: "object",
      properties: {
        limit: {
          type: "number",
          description: "How many unanalyzed items to inspect in this pass (default 5, max 10).",
        },
      },
    },
  },
  {
    type: "function" as const,
    name: "edit_gallery_image",
    description:
      "Autonomously edit a photo in the gallery (smart crop/resize for TikTok 9:16, Instagram 1:1 or 4:5, YouTube 16:9 thumbnail, adjust brightness/saturation, sharpen, grayscale, rotate, or burn a bold hook caption banner onto the image). Saves the result non-destructively as a NEW gallery number #N.",
    parameters: {
      type: "object",
      properties: {
        gallery_number: {
          type: "number",
          description: "Source gallery item number to edit (must be an image).",
        },
        preset: {
          type: "string",
          enum: [
            "original",
            "instagram_square",
            "instagram_portrait",
            "tiktok_vertical",
            "youtube_thumbnail",
          ],
          description:
            "Target social format preset (default 'original').",
        },
        fit: {
          type: "string",
          enum: ["cover", "contain"],
          description:
            "'cover' smart-crops around the main subject (default); 'contain' fits the entire image with dark padding.",
        },
        brightness: {
          type: "number",
          description: "Brightness multiplier from 0.5 to 1.5 (1.0 = unchanged, e.g. 1.15 to brighten).",
        },
        saturation: {
          type: "number",
          description: "Color saturation multiplier from 0 to 2.0 (1.0 = unchanged, e.g. 1.2 for punchier colors).",
        },
        sharpen: {
          type: "boolean",
          description: "If true, applies crisp sharpening.",
        },
        grayscale: {
          type: "boolean",
          description: "If true, converts to black & white.",
        },
        rotate: {
          type: "number",
          enum: [0, 90, 180, 270],
          description: "Clockwise rotation in degrees.",
        },
        caption_overlay: {
          type: "string",
          description:
            "Optional short bold text hook (max ~100 chars) burned cleanly onto the bottom of the image.",
        },
      },
      required: ["gallery_number"],
    },
  },
  {
    type: "function" as const,
    name: "update_gallery_item",
    description:
      "Organize a gallery item by renaming it, updating its searchable tags, or updating its mood/notes.",
    parameters: {
      type: "object",
      properties: {
        gallery_number: {
          type: "number",
          description: "Gallery item number to update.",
        },
        file_name: {
          type: "string",
          description: "Optional new friendly file name.",
        },
        tags: {
          type: "array",
          items: { type: "string" },
          description: "Optional replacement list of lowercase tags.",
        },
        mood: {
          type: "string",
          description: "Optional mood label.",
        },
      },
      required: ["gallery_number"],
    },
  },
  {
    type: "function" as const,
    name: "delete_or_archive_gallery_item",
    description:
      "Archive (hide from active gallery) or permanently delete a gallery item #N when the creator asks to clean up, hide, or remove media.",
    parameters: {
      type: "object",
      properties: {
        gallery_number: {
          type: "number",
          description: "Gallery item number to archive or delete.",
        },
        mode: {
          type: "string",
          enum: ["archive", "delete"],
          description:
            "'archive' hides it safely (default); 'delete' permanently deletes the record and stored file.",
        },
      },
      required: ["gallery_number"],
    },
  },
  {
    type: "function" as const,
    name: "send_gallery_media_to_chat",
    description:
      "Send one or more gallery photos or videos directly as actual Telegram photo/video attachments in this chat so the creator can visually preview them. ALWAYS call this whenever the creator asks to see, show, or send a photo/video from their gallery.",
    parameters: {
      type: "object",
      properties: {
        gallery_numbers: {
          type: "array",
          items: { type: "number" },
          description:
            "Array of gallery numbers to send to the Telegram chat (e.g. [94] or [12, 15], max 5).",
        },
        caption: {
          type: "string",
          description: "Optional short caption for the sent photo/video.",
        },
      },
      required: ["gallery_numbers"],
    },
  },
  {
    type: "function" as const,
    name: "get_connected_accounts",
    description:
      "Check which social media platforms (TikTok, Instagram, YouTube, Facebook, X/Twitter, LinkedIn) the creator has connected.",
    parameters: {
      type: "object",
      properties: {},
    },
  },
  {
    type: "function" as const,
    name: "create_post_draft",
    description:
      "Create a multi-platform post draft for a numbered gallery item with customized captions, titles (for YouTube), and hashtags per platform. Always inspect the gallery item first.",
    parameters: {
      type: "object",
      properties: {
        gallery_number: {
          type: "number",
          description: "Gallery number of the media to post.",
        },
        platforms: {
          type: "array",
          items: {
            type: "string",
            enum: [
              "tiktok",
              "instagram",
              "youtube",
              "facebook",
              "twitter",
              "linkedin",
            ],
          },
          description: "Target social platforms to publish to.",
        },
        platform_payloads: {
          type: "object",
          description:
            "Map of platform name to { caption: string, title?: string, hashtags?: string[] }.",
        },
        scheduled_for: {
          type: "string",
          description:
            "Optional ISO-8601 timestamp if the creator asked to schedule the post for a future time.",
        },
      },
      required: ["gallery_number", "platforms", "platform_payloads"],
    },
  },
  {
    type: "function" as const,
    name: "publish_draft",
    description:
      "Publish an existing pending post draft immediately when the creator confirms by voice or text (e.g. 'yes post it', 'approve', 'go ahead').",
    parameters: {
      type: "object",
      properties: {
        draft_id: {
          type: "string",
          description: "The draft_id returned by create_post_draft.",
        },
      },
      required: ["draft_id"],
    },
  },
  {
    type: "function" as const,
    name: "list_calendar_events",
    description:
      "List events from the creator's Google Calendar within an ISO-8601 date/time range.",
    parameters: {
      type: "object",
      properties: {
        start_iso: {
          type: "string",
          description: "Start of range in ISO-8601 format.",
        },
        end_iso: {
          type: "string",
          description: "End of range in ISO-8601 format.",
        },
      },
      required: ["start_iso", "end_iso"],
    },
  },
  {
    type: "function" as const,
    name: "create_calendar_event",
    description:
      "Create a new event on the creator's Google Calendar (e.g., shoot, sponsor call, meeting).",
    parameters: {
      type: "object",
      properties: {
        title: { type: "string", description: "Event title." },
        start_iso: {
          type: "string",
          description: "Event start time in ISO-8601 format.",
        },
        end_iso: {
          type: "string",
          description: "Event end time in ISO-8601 format.",
        },
        description: {
          type: "string",
          description: "Optional notes or details.",
        },
      },
      required: ["title", "start_iso", "end_iso"],
    },
  },
  {
    type: "function" as const,
    name: "delete_calendar_event",
    description: "Delete/cancel an event on the creator's Google Calendar.",
    parameters: {
      type: "object",
      properties: {
        event_id: {
          type: "string",
          description: "Google Calendar event ID from list_calendar_events.",
        },
      },
      required: ["event_id"],
    },
  },
  {
    type: "function" as const,
    name: "create_reminder",
    description:
      "Set a smart reminder that pings the creator in Telegram at a specific time.",
    parameters: {
      type: "object",
      properties: {
        title: { type: "string", description: "What to remind the creator about." },
        remind_at_iso: {
          type: "string",
          description: "ISO-8601 timestamp when to send the reminder.",
        },
        notes: { type: "string", description: "Optional extra context." },
      },
      required: ["title", "remind_at_iso"],
    },
  },
  {
    type: "function" as const,
    name: "list_reminders",
    description: "List the creator's upcoming pending reminders.",
    parameters: {
      type: "object",
      properties: {},
    },
  },
  {
    type: "function" as const,
    name: "save_memory",
    description:
      "Save a persistent long-term memory about the creator (e.g. a preference, brand rule, sponsor detail, or content idea) so you remember it permanently across all future sessions.",
    parameters: {
      type: "object",
      properties: {
        category: {
          type: "string",
          enum: ["preference", "brand_fact", "sponsor", "content_idea", "rule"],
          description: "Category of memory.",
        },
        content: {
          type: "string",
          description: "Concise fact or rule to remember permanently.",
        },
      },
      required: ["category", "content"],
    },
  },
  {
    type: "function" as const,
    name: "list_memories",
    description: "Recall the creator's saved persistent working memories.",
    parameters: {
      type: "object",
      properties: {},
    },
  },
  {
    type: "function" as const,
    name: "create_routine",
    description:
      "Create an always-on autonomous background routine (like OpenAI Dots). Use trigger_type='on_new_media' to automatically react whenever a new video/photo lands in the Gallery, or trigger_type='daily_time' with schedule_time='HH:MM' for a daily scheduled briefing or check.",
    parameters: {
      type: "object",
      properties: {
        name: {
          type: "string",
          description: "Short name for the routine (e.g. 'Auto-Draft New Videos' or 'Morning Briefing').",
        },
        trigger_type: {
          type: "string",
          enum: ["on_new_media", "daily_time"],
          description: "When this routine runs automatically.",
        },
        schedule_time: {
          type: "string",
          description: "Required when trigger_type='daily_time': 24-hour HH:MM in creator's timezone (e.g. '08:00').",
        },
        instruction: {
          type: "string",
          description:
            "Exact goal the agent should execute autonomously when triggered (e.g. 'Inspect the new video and create a TikTok + Instagram draft for my approval').",
        },
      },
      required: ["name", "trigger_type", "instruction"],
    },
  },
  {
    type: "function" as const,
    name: "list_routines",
    description: "List the creator's configured autonomous background routines.",
    parameters: {
      type: "object",
      properties: {},
    },
  },
  {
    type: "function" as const,
    name: "toggle_routine",
    description: "Enable, pause, or delete an autonomous background routine.",
    parameters: {
      type: "object",
      properties: {
        routine_id: { type: "string", description: "Routine ID from list_routines." },
        action: {
          type: "string",
          enum: ["enable", "pause", "delete"],
          description: "Whether to enable, pause, or delete the routine.",
        },
      },
      required: ["routine_id", "action"],
    },
  },
  {
    type: "function" as const,
    name: "get_recent_activity",
    description:
      "Show what the autonomous agent did in the background recently (crawled videos, ran routines, sent reminders, published posts).",
    parameters: {
      type: "object",
      properties: {
        limit: { type: "number", description: "Max entries to return (default 10)." },
      },
    },
  },
];

export async function publishPostDraftById(
  userId: string,
  draftId: string
): Promise<{
  ok: boolean;
  results: Record<string, { ok: boolean; url?: string; error?: string }>;
}> {
  const supabase = createAdminClient();
  const { data: draft, error: draftErr } = await supabase
    .from("post_drafts")
    .select("*")
    .eq("id", draftId)
    .eq("user_id", userId)
    .single();

  if (draftErr || !draft) {
    throw new Error("Post draft not found.");
  }

  const { data: media, error: mediaErr } = await supabase
    .from("media_items")
    .select("*")
    .eq("id", draft.media_item_id)
    .eq("user_id", userId)
    .single();

  if (mediaErr || !media) {
    throw new Error("Attached gallery media item not found.");
  }

  // Atomically claim the draft for publishing to prevent double-publish race conditions
  const { data: claimed, error: claimErr } = await supabase
    .from("post_drafts")
    .update({ status: "publishing", updated_at: new Date().toISOString() })
    .eq("id", draft.id)
    .eq("user_id", userId)
    .in("status", ["pending_approval", "scheduled", "failed"])
    .select("id")
    .maybeSingle();

  if (claimErr || !claimed) {
    throw new Error("This post draft is already published or currently publishing.");
  }

  const { publicUrl } = await ensureMediaAnalyzed(userId, media as MediaItem);
  if (!publicUrl) {
    await supabase
      .from("post_drafts")
      .update({ status: "failed", updated_at: new Date().toISOString() })
      .eq("id", draft.id)
      .eq("user_id", userId);
    throw new Error(
      "Could not generate a public media URL for publishing. Please re-sync the gallery item."
    );
  }

  const { data: socialConn } = await supabase
    .from("oauth_connections")
    .select("*")
    .eq("user_id", userId)
    .eq("provider", "late_social")
    .single();

  const targetPlatforms = draft.platforms as SocialPlatform[];
  const onlyDirectX =
    isDirectXConfigured() &&
    !draft.scheduled_for &&
    targetPlatforms.length > 0 &&
    targetPlatforms.every((p) => p === "twitter");

  if (!socialConn?.external_account_id && !onlyDirectX) {
    await supabase
      .from("post_drafts")
      .update({ status: "failed", updated_at: new Date().toISOString() })
      .eq("id", draft.id)
      .eq("user_id", userId);
    throw new Error(
      "No social media accounts connected yet. Connect your accounts on the Web Dashboard (/connections)."
    );
  }

  const publisher = getSocialPublisher();
  const { results } = await publisher.publish({
    userId,
    profileId: socialConn?.external_account_id || "",
    mediaUrl: publicUrl,
    mediaType: (media as MediaItem).mime_type.startsWith("video/")
      ? "video"
      : "image",
    platforms: targetPlatforms,
    payloads: draft.platform_payloads as PlatformPayloadMap,
    scheduledFor: draft.scheduled_for,
  });

  const succeededPlatforms = Object.entries(results)
    .filter(([, r]) => r.ok)
    .map(([p]) => p);

  const allFailed = succeededPlatforms.length === 0;
  const finalStatus = allFailed
    ? "failed"
    : draft.scheduled_for
      ? "scheduled"
      : "published";

  await supabase
    .from("post_drafts")
    .update({
      status: finalStatus,
      publish_results: results,
      updated_at: new Date().toISOString(),
    })
    .eq("id", draft.id);

  if (succeededPlatforms.length > 0) {
    const merged = Array.from(
      new Set([...((media as MediaItem).posted_platforms || []), ...succeededPlatforms])
    );
    await supabase
      .from("media_items")
      .update({ posted_platforms: merged })
      .eq("id", media.id);
  }

  return { ok: !allFailed, results };
}

function formatLocalDateKey(isoDate: string, timezone: string): {
  dateKey: string;
  localDateTime: string;
} {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return { dateKey: isoDate.slice(0, 10), localDateTime: isoDate };
  }
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(date);
    const get = (t: string) => parts.find((p) => p.type === t)?.value || "00";
    const dateKey = `${get("year")}-${get("month")}-${get("day")}`;
    return {
      dateKey,
      localDateTime: `${dateKey} ${get("hour")}:${get("minute")}`,
    };
  } catch {
    return {
      dateKey: date.toISOString().slice(0, 10),
      localDateTime: date.toISOString(),
    };
  }
}

export async function executeAgentTool(
  name: string,
  args: Record<string, unknown>,
  ctx: AgentToolContext
): Promise<unknown> {
  const supabase = createAdminClient();

  switch (name) {
    case "list_gallery_items": {
      const limit = typeof args.limit === "number" ? Math.min(args.limit, 25) : 10;
      const filter = args.filter === "unposted" ? "unposted" : "all";
      const { data, error } = await supabase
        .from("media_items")
        .select("*")
        .eq("user_id", ctx.userId)
        .order("gallery_number", { ascending: false })
        .limit(limit * 2);

      if (error) return { error: error.message };
      const items = ((data || []) as MediaItem[])
        .filter((item) => !item.is_archived)
        .filter((item) =>
          filter === "unposted" ? (item.posted_platforms || []).length === 0 : true
        )
        .slice(0, limit)
        .map((item) => ({
          gallery_number: item.gallery_number,
          file_name: item.file_name,
          source: item.source,
          mime_type: item.mime_type,
          duration_sec: item.duration_sec,
          ai_summary: item.ai_summary,
          ai_tags: item.ai_tags || [],
          ai_mood: item.ai_mood || null,
          ai_quality_score: item.ai_quality_score ?? null,
          best_platforms: item.best_platforms || [],
          posted_platforms: item.posted_platforms || [],
          created_at: item.created_at,
        }));
      return { count: items.length, items };
    }

    case "inspect_gallery_item": {
      const galleryNumber = Number(args.gallery_number);
      const { data: media, error } = await supabase
        .from("media_items")
        .select("*")
        .eq("user_id", ctx.userId)
        .eq("gallery_number", galleryNumber)
        .single();

      if (error || !media) {
        return {
          error: `Gallery item #${galleryNumber} not found. Ask the creator to check their gallery list or forward a video.`,
        };
      }

      const analysis = await ensureMediaAnalyzed(
        ctx.userId,
        media as MediaItem
      );
      return {
        gallery_number: media.gallery_number,
        file_name: media.file_name,
        date_local: formatLocalDateKey(media.created_at, ctx.timezone).localDateTime,
        created_at: media.created_at,
        mime_type: media.mime_type,
        duration_sec: media.duration_sec,
        posted_platforms: media.posted_platforms,
        ai_summary: analysis.summary,
        ai_tags: analysis.tags,
        ai_mood: analysis.mood,
        ai_quality_score: analysis.qualityScore,
        best_platforms: analysis.bestPlatforms,
        aspect_ratio: analysis.aspectRatio,
      };
    }

    case "search_gallery": {
      const { data, error } = await supabase
        .from("media_items")
        .select("*")
        .eq("user_id", ctx.userId)
        .order("gallery_number", { ascending: false })
        .limit(200);

      if (error) return { error: error.message };

      return searchMediaVault((data || []) as MediaItem[], {
        query: typeof args.query === "string" ? args.query : undefined,
        mediaType: typeof args.media_type === "string" ? args.media_type : "all",
        source: typeof args.source === "string" ? args.source : "all",
        onlyUnposted: Boolean(args.only_unposted),
        platform: args.platform ? String(args.platform) : null,
        minScore: typeof args.min_score === "number" ? args.min_score : null,
        sortBy: typeof args.sort_by === "string" ? args.sort_by : "newest",
        dateFrom: typeof args.date_from === "string" ? args.date_from : null,
        dateTo: typeof args.date_to === "string" ? args.date_to : null,
        limit: typeof args.limit === "number" ? args.limit : 10,
        timezone: ctx.timezone,
      });
    }

    case "scan_and_index_gallery": {
      const limit =
        typeof args.limit === "number"
          ? Math.max(1, Math.min(10, args.limit))
          : 5;
      const indexed = await analyzeUnindexedGalleryItems(ctx.userId, limit);
      return {
        indexed_count: indexed.length,
        items: indexed,
        message:
          indexed.length > 0
            ? `Analyzed and indexed ${indexed.length} gallery item(s) with tags, mood, and quality scores.`
            : "All active gallery items are already indexed!",
      };
    }

    case "edit_gallery_image": {
      const galleryNumber = Number(args.gallery_number);
      const { data: media, error } = await supabase
        .from("media_items")
        .select("*")
        .eq("user_id", ctx.userId)
        .eq("gallery_number", galleryNumber)
        .single();

      if (error || !media) {
        return { error: `Gallery item #${galleryNumber} not found.` };
      }

      try {
        const { item, appliedEdits } = await editGalleryImage(
          ctx.userId,
          media as MediaItem,
          {
            preset: (args.preset as ImageEditPreset) || "original",
            fit: args.fit === "contain" ? "contain" : "cover",
            brightness:
              typeof args.brightness === "number" ? args.brightness : undefined,
            saturation:
              typeof args.saturation === "number" ? args.saturation : undefined,
            sharpen: Boolean(args.sharpen),
            grayscale: Boolean(args.grayscale),
            rotate:
              args.rotate === 90 ||
              args.rotate === 180 ||
              args.rotate === 270
                ? args.rotate
                : undefined,
            captionOverlay:
              typeof args.caption_overlay === "string"
                ? args.caption_overlay
                : undefined,
          }
        );

        if (item.public_url) {
          ctx.mediaToSend.push({
            galleryNumber: item.gallery_number,
            fileName: item.file_name,
            mimeType: item.mime_type,
            publicUrl: item.public_url,
            caption: `Edited #${item.gallery_number} (from #${galleryNumber}): ${appliedEdits.join(", ") || "enhanced"}`,
          });
        }

        return {
          ok: true,
          new_gallery_number: item.gallery_number,
          file_name: item.file_name,
          public_url: item.public_url,
          applied_edits: appliedEdits,
          message: `Saved edited image as #${item.gallery_number} (${appliedEdits.join(", ") || "enhanced"}) and queued it to send in Telegram chat. Original #${galleryNumber} was preserved.`,
        };
      } catch (err) {
        return {
          error:
            err instanceof Error ? err.message : "Failed to edit gallery image.",
        };
      }
    }

    case "update_gallery_item": {
      const galleryNumber = Number(args.gallery_number);
      const updates: Record<string, unknown> = {};

      if (typeof args.file_name === "string" && args.file_name.trim()) {
        updates.file_name = args.file_name
          .trim()
          .replace(/[^\w.\-() ]+/g, "_")
          .slice(0, 180);
      }
      if (Array.isArray(args.tags)) {
        updates.ai_tags = args.tags
          .filter((t): t is string => typeof t === "string")
          .map((t) => t.trim().toLowerCase().replace(/^#/, ""))
          .filter(Boolean)
          .slice(0, 15);
      }
      if (typeof args.mood === "string" && args.mood.trim()) {
        updates.ai_mood = args.mood.trim().toLowerCase().slice(0, 40);
      }

      if (Object.keys(updates).length === 0) {
        return { error: "Provide at least one field to update (file_name, tags, or mood)." };
      }

      const { data: updated, error } = await supabase
        .from("media_items")
        .update(updates)
        .eq("user_id", ctx.userId)
        .eq("gallery_number", galleryNumber)
        .select("gallery_number, file_name, ai_tags, ai_mood")
        .single();

      if (error || !updated) {
        return {
          error: error?.message || `Gallery item #${galleryNumber} not found.`,
        };
      }

      return { ok: true, item: updated };
    }

    case "delete_or_archive_gallery_item": {
      const galleryNumber = Number(args.gallery_number);
      const mode = args.mode === "delete" ? "delete" : "archive";

      const { data: media, error: findErr } = await supabase
        .from("media_items")
        .select("id, gallery_number, file_name, storage_path")
        .eq("user_id", ctx.userId)
        .eq("gallery_number", galleryNumber)
        .single();

      if (findErr || !media) {
        return { error: `Gallery item #${galleryNumber} not found.` };
      }

      if (mode === "archive") {
        const { error } = await supabase
          .from("media_items")
          .update({ is_archived: true })
          .eq("id", media.id)
          .eq("user_id", ctx.userId);
        if (error) return { error: error.message };
        return {
          ok: true,
          action: "archived",
          gallery_number: galleryNumber,
          file_name: media.file_name,
        };
      }

      if (media.storage_path) {
        await supabase.storage
          .from("media-vault")
          .remove([media.storage_path])
          .catch(() => {});
      }

      const { error } = await supabase
        .from("media_items")
        .delete()
        .eq("id", media.id)
        .eq("user_id", ctx.userId);
      if (error) return { error: error.message };

      return {
        ok: true,
        action: "deleted",
        gallery_number: galleryNumber,
        file_name: media.file_name,
      };
    }

    case "send_gallery_media_to_chat": {
      const rawNums = Array.isArray(args.gallery_numbers)
        ? args.gallery_numbers
        : typeof args.gallery_number === "number"
          ? [args.gallery_number]
          : [];
      const numbers = rawNums
        .map((n) => Number(n))
        .filter((n) => Number.isFinite(n) && n > 0)
        .slice(0, 5);

      if (numbers.length === 0) {
        return { error: "Provide at least one valid gallery_number to send." };
      }

      const customCaption =
        typeof args.caption === "string" && args.caption.trim()
          ? args.caption.trim().slice(0, 900)
          : undefined;

      const queued: Array<{ gallery_number: number; file_name: string }> = [];
      const missing: number[] = [];

      for (const num of numbers) {
        const { data: media } = await supabase
          .from("media_items")
          .select("*")
          .eq("user_id", ctx.userId)
          .eq("gallery_number", num)
          .maybeSingle();

        if (!media) {
          missing.push(num);
          continue;
        }

        let publicUrl = (media as MediaItem).public_url;
        if (!publicUrl) {
          const analyzed = await ensureMediaAnalyzed(
            ctx.userId,
            media as MediaItem
          );
          publicUrl = analyzed.publicUrl;
        }

        if (!publicUrl) {
          missing.push(num);
          continue;
        }

        ctx.mediaToSend.push({
          galleryNumber: media.gallery_number,
          fileName: media.file_name,
          mimeType: media.mime_type,
          publicUrl,
          caption:
            customCaption || `#${media.gallery_number} — ${media.file_name}`,
        });
        queued.push({
          gallery_number: media.gallery_number,
          file_name: media.file_name,
        });
      }

      return {
        ok: queued.length > 0,
        queued,
        missing,
        message:
          queued.length > 0
            ? `Queued ${queued.length} media item(s) to be sent directly as photo/video attachment(s) in this Telegram chat.`
            : "Could not load media URL for the requested gallery item(s).",
      };
    }

    case "get_connected_accounts": {
      const { data: socialConn } = await supabase
        .from("oauth_connections")
        .select("external_account_id")
        .eq("user_id", ctx.userId)
        .eq("provider", "late_social")
        .single();

      if (!socialConn?.external_account_id) {
        if (isDirectXConfigured()) {
          return {
            connected: [
              {
                id: "x-direct",
                platform: "twitter",
                username: process.env.X_USERNAME || "x-direct",
                displayName: "X (Direct API)",
              },
            ],
          };
        }
        return {
          connected: [],
          message:
            "No social accounts connected yet. Direct the creator to /connections on the Web Dashboard.",
        };
      }

      try {
        const accounts = await getSocialPublisher().listConnectedAccounts(
          socialConn.external_account_id
        );
        return { connected: accounts };
      } catch (err) {
        return {
          error:
            err instanceof Error
              ? err.message
              : "Failed to query connected accounts.",
        };
      }
    }

    case "create_post_draft": {
      const galleryNumber = Number(args.gallery_number);
      const platforms = (args.platforms as SocialPlatform[]) || [];
      const payloads = (args.platform_payloads as PlatformPayloadMap) || {};
      const scheduledFor =
        typeof args.scheduled_for === "string" ? args.scheduled_for : null;

      const { data: media, error: mediaErr } = await supabase
        .from("media_items")
        .select("id, gallery_number, file_name")
        .eq("user_id", ctx.userId)
        .eq("gallery_number", galleryNumber)
        .single();

      if (mediaErr || !media) {
        return { error: `Gallery item #${galleryNumber} not found.` };
      }

      const { data: draft, error: draftErr } = await supabase
        .from("post_drafts")
        .insert({
          user_id: ctx.userId,
          media_item_id: media.id,
          platforms,
          platform_payloads: payloads,
          status: scheduledFor ? "scheduled" : "pending_approval",
          scheduled_for: scheduledFor,
        })
        .select("*")
        .single();

      if (draftErr || !draft) {
        return { error: draftErr?.message || "Failed to save draft." };
      }

      const typedDraft = draft as PostDraft;

      // If auto-post is enabled and not scheduled for the future, publish immediately
      // and do NOT push to ctx.createdDrafts as pending_approval (prevents stale Approve & Post buttons).
      if (ctx.autoPostEnabled && !scheduledFor) {
        try {
          const pubResult = await publishPostDraftById(
            ctx.userId,
            typedDraft.id
          );
          typedDraft.status = pubResult.ok ? "published" : "failed";
          ctx.createdDrafts.push(typedDraft);
          return {
            draft_id: typedDraft.id,
            auto_posted: pubResult.ok,
            publish_results: pubResult.results,
          };
        } catch (err) {
          typedDraft.status = "failed";
          ctx.createdDrafts.push(typedDraft);
          return {
            draft_id: typedDraft.id,
            auto_posted: false,
            error:
              err instanceof Error ? err.message : "Auto-post failed.",
          };
        }
      }

      ctx.createdDrafts.push(typedDraft);

      return {
        draft_id: typedDraft.id,
        status: typedDraft.status,
        gallery_number: galleryNumber,
        platforms,
        message:
          "Draft saved. Present the per-platform captions clearly to the creator so they can tap Approve & Post.",
      };
    }

    case "publish_draft": {
      if (ctx.isBackgroundRoutine) {
        return {
          error:
            "Autonomous background routines cannot publish drafts directly. Present the draft to the creator for 1-tap approval.",
        };
      }
      const draftId = String(args.draft_id || "");
      if (!draftId) {
        return { error: "Missing draft_id." };
      }
      try {
        const pubResult = await publishPostDraftById(ctx.userId, draftId);
        return {
          draft_id: draftId,
          published: pubResult.ok,
          results: pubResult.results,
        };
      } catch (err) {
        return {
          error:
            err instanceof Error ? err.message : "Failed to publish draft.",
        };
      }
    }

    case "list_calendar_events": {
      try {
        const events = await listCalendarEvents({
          userId: ctx.userId,
          timeMinIso: String(args.start_iso),
          timeMaxIso: String(args.end_iso),
        });
        return { count: events.length, events };
      } catch (err) {
        return {
          error:
            err instanceof Error ? err.message : "Calendar lookup failed.",
        };
      }
    }

    case "create_calendar_event": {
      try {
        const event = await createCalendarEvent({
          userId: ctx.userId,
          title: String(args.title),
          startIso: String(args.start_iso),
          endIso: String(args.end_iso),
          description:
            typeof args.description === "string" ? args.description : undefined,
          timezone: ctx.timezone,
        });
        return { created: true, event };
      } catch (err) {
        return {
          error:
            err instanceof Error ? err.message : "Calendar create failed.",
        };
      }
    }

    case "delete_calendar_event": {
      if (ctx.isBackgroundRoutine) {
        return {
          error:
            "Autonomous background routines cannot delete calendar events without explicit creator confirmation.",
        };
      }
      try {
        return await deleteCalendarEvent({
          userId: ctx.userId,
          eventId: String(args.event_id),
        });
      } catch (err) {
        return {
          error:
            err instanceof Error ? err.message : "Calendar delete failed.",
        };
      }
    }

    case "create_reminder": {
      const { data, error } = await supabase
        .from("reminders")
        .insert({
          user_id: ctx.userId,
          title: String(args.title),
          notes: typeof args.notes === "string" ? args.notes : null,
          remind_at: String(args.remind_at_iso),
          status: "pending",
        })
        .select("*")
        .single();

      if (error) return { error: error.message };
      return { created: true, reminder: data };
    }

    case "list_reminders": {
      const { data, error } = await supabase
        .from("reminders")
        .select("id, title, notes, remind_at, status")
        .eq("user_id", ctx.userId)
        .eq("status", "pending")
        .order("remind_at", { ascending: true })
        .limit(15);

      if (error) return { error: error.message };
      return { count: (data || []).length, reminders: data || [] };
    }

    case "save_memory": {
      const category = String(args.category || "preference");
      const content = String(args.content || "").trim();
      if (!content) return { error: "Memory content cannot be empty." };

      const { data, error } = await supabase
        .from("agent_memories")
        .insert({
          user_id: ctx.userId,
          category,
          content,
        })
        .select("id, category, content, created_at")
        .single();

      if (error) return { error: error.message };
      return { saved: true, memory: data };
    }

    case "list_memories": {
      const { data, error } = await supabase
        .from("agent_memories")
        .select("id, category, content, created_at")
        .eq("user_id", ctx.userId)
        .order("created_at", { ascending: false })
        .limit(25);

      if (error) return { error: error.message };
      return { count: (data || []).length, memories: data || [] };
    }

    case "create_routine": {
      const name = String(args.name || "Untitled Routine").trim();
      const triggerType =
        args.trigger_type === "daily_time" ? "daily_time" : "on_new_media";
      const scheduleTime =
        triggerType === "daily_time"
          ? String(args.schedule_time || "08:00").trim()
          : null;
      const instruction = String(args.instruction || "").trim();
      if (!instruction) return { error: "Routine instruction is required." };

      const { data, error } = await supabase
        .from("agent_routines")
        .insert({
          user_id: ctx.userId,
          name,
          trigger_type: triggerType,
          schedule_time: scheduleTime,
          instruction,
          enabled: true,
        })
        .select("*")
        .single();

      if (error) return { error: error.message };
      return { created: true, routine: data };
    }

    case "list_routines": {
      const { data, error } = await supabase
        .from("agent_routines")
        .select("id, name, trigger_type, schedule_time, instruction, enabled, last_run_at")
        .eq("user_id", ctx.userId)
        .order("created_at", { ascending: false });

      if (error) return { error: error.message };
      return { count: (data || []).length, routines: data || [] };
    }

    case "toggle_routine": {
      const routineId = String(args.routine_id || "");
      const action = String(args.action || "");
      if (!routineId) return { error: "Missing routine_id." };

      if (action === "delete") {
        const { error } = await supabase
          .from("agent_routines")
          .delete()
          .eq("id", routineId)
          .eq("user_id", ctx.userId);
        if (error) return { error: error.message };
        return { deleted: true, routine_id: routineId };
      }

      const enabled = action === "enable";
      const { error } = await supabase
        .from("agent_routines")
        .update({ enabled })
        .eq("id", routineId)
        .eq("user_id", ctx.userId);
      if (error) return { error: error.message };
      return { updated: true, routine_id: routineId, enabled };
    }

    case "get_recent_activity": {
      const limit = typeof args.limit === "number" ? Math.min(args.limit, 25) : 10;
      const { data, error } = await supabase
        .from("agent_activity")
        .select("kind, summary, created_at")
        .eq("user_id", ctx.userId)
        .order("created_at", { ascending: false })
        .limit(limit);

      if (error) return { error: error.message };
      return { count: (data || []).length, activity: data || [] };
    }

    default:
      return { error: `Unknown tool: ${name}` };
  }
}
