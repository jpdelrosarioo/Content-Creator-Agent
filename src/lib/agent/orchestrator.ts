import { GoogleGenAI } from "@google/genai";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  AGENT_TOOL_DECLARATIONS,
  executeAgentTool,
  type AgentToolContext,
  type OutgoingMediaAttachment,
} from "./tools";
import type { BrandProfile, PostDraft, UserProfile } from "@/types/database";

const PRIMARY_MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
const FALLBACK_MODELS = Array.from(
  new Set([PRIMARY_MODEL, "gemini-3.5-flash-lite", "gemini-4-hydrogen", "gemini-4-argon"])
);
const MAX_TOOL_ROUNDS = 8;

function isTransientCapacityError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes("503") ||
    msg.includes("429") ||
    msg.includes("UNAVAILABLE") ||
    msg.includes("high demand") ||
    msg.includes("overloaded")
  );
}

async function createInteractionResilient(
  ai: GoogleGenAI,
  params: {
    input: unknown;
    system_instruction: string;
    tools: unknown;
    previous_interaction_id?: string;
    preferredModel?: string;
  }
) {
  const models = params.preferredModel
    ? Array.from(new Set([params.preferredModel, ...FALLBACK_MODELS]))
    : FALLBACK_MODELS;

  let lastErr: unknown;
  for (let i = 0; i < models.length; i++) {
    const model = models[i];
    const isFallbackSwitch = i > 0;
    try {
      const interaction = await ai.interactions.create({
        model,
        input: params.input as never,
        system_instruction: params.system_instruction,
        tools: params.tools as never,
        ...(!isFallbackSwitch && params.previous_interaction_id
          ? { previous_interaction_id: params.previous_interaction_id }
          : {}),
      });
      return { interaction, modelUsed: model };
    } catch (err) {
      lastErr = err;
      if (!isTransientCapacityError(err)) {
        throw err;
      }
      // Brief pause before trying the next available model
      await new Promise((r) => setTimeout(r, 250));
    }
  }
  throw lastErr;
}

export interface AgentTurnResult {
  replyText: string;
  pendingDrafts: PostDraft[];
  mediaToSend: OutgoingMediaAttachment[];
}

function buildSystemInstruction(
  profile: UserProfile,
  brand: BrandProfile | null,
  memories: Array<{ category: string; content: string }>,
  routines: Array<{ name: string; trigger_type: string; schedule_time: string | null; instruction: string }>
): string {
  const nowIso = new Date().toISOString();
  const rules = brand?.platform_rules
    ? JSON.stringify(brand.platform_rules, null, 2)
    : "{}";

  const memoryBlock =
    memories.length > 0
      ? memories.map((m) => `- [${m.category}] ${m.content}`).join("\n")
      : "- None saved yet.";

  const routineBlock =
    routines.length > 0
      ? routines
          .map(
            (r) =>
              `- ${r.name} (${r.trigger_type}${r.schedule_time ? ` @ ${r.schedule_time}` : ""}): ${r.instruction}`
          )
          .join("\n")
      : "- No autonomous routines active yet.";

  return [
    "You are CreatorPilot, an always-on, persistent AI Dot for a busy content creator (inspired by OpenAI Dots).",
    `Current UTC time: ${nowIso}. Creator timezone: ${profile.timezone}.`,
    `Auto-post mode: ${profile.auto_post_enabled ? "ENABLED (drafts publish immediately)" : "DISABLED (show preview for 1-tap approval)"}.`,
    "",
    "Creator Brand Voice:",
    `- Niche: ${brand?.niche || "General Content Creator"}`,
    `- Tone: ${brand?.tone_guidelines || "Authentic, punchy, concise"}`,
    `- Default Language: ${brand?.default_language || "English"}`,
    `- Signature Hashtags: ${(brand?.signature_hashtags || []).join(" ") || "None"}`,
    `- Platform Caption Rules:\n${rules}`,
    "",
    "Persistent Working Memory (always honor these):",
    memoryBlock,
    "",
    "Active Autonomous Routines:",
    routineBlock,
    "",
    "Core Operating Rules:",
    `0. Priority order: (a) ALWAYS follow what the creator directly asks in their Telegram message first — if they give an exact caption, language, tone, or hashtags in chat/voice, use it verbatim without rewriting or translating it. (b) Otherwise, default to their Agent Settings: Language (${brand?.default_language || "English"}), Tone (${brand?.tone_guidelines || "Authentic, punchy, concise"}), and Signature Hashtags when appropriate.`,
    "1. Autonomous Gallery Access (OpenClaw-style): You have full autonomous control over the creator's gallery — you can browse, search, scan/index, edit, tag, rename, archive, and post media by yourself.",
    "   - If the creator asks to find, pick, or post media without giving an exact #N (e.g. 'find my best unposted video', 'post a gym photo to Instagram', 'what do I have for TikTok?'), call search_gallery first. If unindexed_count > 0 and you need to see what's inside those items, call scan_and_index_gallery automatically before picking.",
    "   - STRICT SOURCE ACCURACY: Media Sources are strictly separated: 'phone_gallery' (uploaded via /gallery or mobile Share Sheet), 'telegram_upload' (sent directly in this Telegram chat), 'google_photos', and 'google_drive'. When the creator asks for items 'from my phone gallery', ALWAYS pass source='phone_gallery' to search_gallery; when they ask for photos/videos they sent in Telegram, pass source='telegram_upload'. If a source filter returns 0 items, NEVER silently substitute Google Photos, Google Drive, or another source — follow the tool's hint (e.g., if Phone Gallery is empty but Telegram Uploads exist, report 0 Phone Gallery items and ask if they want to see their latest Telegram Upload).",
    "   - When the creator gives a specific #N (e.g. 'post #3 to TikTok'), ALWAYS call inspect_gallery_item(gallery_number) first so your captions reflect the actual media content.",
    "   - If the creator asks to crop, resize for TikTok/Instagram/YouTube, brighten, enhance, rotate, or add a text hook banner to a photo, call edit_gallery_image — it saves a new #N non-destructively and automatically sends the edited photo in Telegram.",
    "   - You CAN send actual photos and videos directly in Telegram chat! Whenever the creator asks to see, show, preview, or send a gallery item (e.g. 'show me #94', 'send me that photo'), ALWAYS call send_gallery_media_to_chat([94]) — NEVER say you cannot send images or videos.",
    "   - If the creator asks to organize, rename, re-tag, archive, or delete gallery items, use update_gallery_item or delete_or_archive_gallery_item.",
    "2. Tailor captions uniquely per platform following the Platform Caption Rules and Persistent Working Memory.",
    "3. Call create_post_draft with all tailored platform_payloads. If the creator later confirms by voice/text ('yes post it', 'approve'), call publish_draft(draft_id).",
    "4. If the creator shares a lasting preference, sponsor detail, or rule ('remember I never use emojis on LinkedIn'), proactively call save_memory.",
    "5. If the creator delegates an ongoing rule ('whenever a new video drops in my gallery, draft TikTok and IG captions for me' or 'brief me every morning at 8 AM'), call create_routine.",
    "6. For calendar events and reminders, resolve relative dates/times accurately using the creator's timezone.",
    "7. Keep Telegram responses crisp, structured, and easy to scan on a phone.",
    "8. Batch independent tool calls in the same turn whenever possible to minimize latency.",
    "9. For Instagram image posts, the publishing pipeline automatically resizes/pads wide or tall images (such as banners or logos) onto a 1080x1080 square canvas — never refuse to publish an image to Instagram because of its aspect ratio.",
  ].join("\n");
}

export async function runCreatorAgentTurn(params: {
  userId: string;
  text?: string;
  audioBuffer?: Buffer;
  audioMimeType?: string;
  isBackgroundRoutine?: boolean;
}): Promise<AgentTurnResult> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY is not configured.");

  const supabase = createAdminClient();
  const [
    { data: profile },
    { data: brand },
    { data: memories },
    { data: routines },
  ] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", params.userId).single(),
    supabase
      .from("brand_profiles")
      .select("*")
      .eq("user_id", params.userId)
      .single(),
    supabase
      .from("agent_memories")
      .select("category, content")
      .eq("user_id", params.userId)
      .order("created_at", { ascending: false })
      .limit(15),
    supabase
      .from("agent_routines")
      .select("name, trigger_type, schedule_time, instruction")
      .eq("user_id", params.userId)
      .eq("enabled", true),
  ]);

  if (!profile) {
    throw new Error("Creator profile not found.");
  }

  const typedProfile = profile as UserProfile;
  const typedBrand = (brand as BrandProfile | null) || null;
  const systemInstruction = buildSystemInstruction(
    typedProfile,
    typedBrand,
    (memories as Array<{ category: string; content: string }>) || [],
    (routines as Array<{
      name: string;
      trigger_type: string;
      schedule_time: string | null;
      instruction: string;
    }>) || []
  );

  const ai = new GoogleGenAI({ apiKey });

  // Build multimodal input (voice note + optional text)
  const inputParts: Array<Record<string, unknown>> = [];
  if (params.audioBuffer) {
    inputParts.push({
      type: "audio",
      data: params.audioBuffer.toString("base64"),
      mime_type: params.audioMimeType || "audio/ogg",
    });
  }
  if (params.text) {
    inputParts.push({
      type: "text",
      text: params.text,
    });
  }
  if (inputParts.length === 0) {
    return {
      replyText: "I didn't receive any text or voice message. Try again!",
      pendingDrafts: [],
      mediaToSend: [],
    };
  }

  const toolCtx: AgentToolContext = {
    userId: params.userId,
    timezone: typedProfile.timezone,
    // Background routines always require explicit 1-tap approval (OpenAI Dots safety tier!)
    autoPostEnabled: params.isBackgroundRoutine
      ? false
      : typedProfile.auto_post_enabled,
    isBackgroundRoutine: Boolean(params.isBackgroundRoutine),
    createdDrafts: [],
    mediaToSend: [],
  };

  let { interaction, modelUsed } = await createInteractionResilient(ai, {
    input: [
      {
        type: "user_input",
        content: inputParts,
      },
    ],
    system_instruction: systemInstruction,
    tools: AGENT_TOOL_DECLARATIONS,
    ...(!params.isBackgroundRoutine && typedProfile.last_interaction_id
      ? { previous_interaction_id: typedProfile.last_interaction_id }
      : {}),
  });

  // Tool-calling loop
  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    const steps = (interaction.steps || []) as Array<{
      type?: string;
      id?: string;
      name?: string;
      arguments?: Record<string, unknown>;
    }>;

    const functionCalls = steps.filter((s) => s.type === "function_call");
    if (functionCalls.length === 0) {
      break;
    }

    const toolResults = await Promise.all(
      functionCalls.map(async (fc) => {
        const result = await executeAgentTool(
          fc.name || "",
          fc.arguments || {},
          toolCtx
        );
        return {
          type: "function_result" as const,
          call_id: fc.id || "",
          name: fc.name || "",
          result: JSON.stringify(result),
        };
      })
    );

    const next = await createInteractionResilient(ai, {
      preferredModel: modelUsed,
      previous_interaction_id: interaction.id,
      system_instruction: systemInstruction,
      tools: AGENT_TOOL_DECLARATIONS,
      input: toolResults,
    });
    interaction = next.interaction;
    modelUsed = next.modelUsed;
  }

  // Persist stateful interaction ID for interactive chat turns
  if (!params.isBackgroundRoutine && interaction.id) {
    await supabase
      .from("profiles")
      .update({ last_interaction_id: interaction.id })
      .eq("id", params.userId);
  }

  const pendingDrafts = toolCtx.createdDrafts.filter(
    (d) => d.status === "pending_approval"
  );

  return {
    replyText:
      interaction.output_text?.trim() ||
      "Done! Let me know what you'd like to do next.",
    pendingDrafts,
    mediaToSend: toolCtx.mediaToSend,
  };
}
