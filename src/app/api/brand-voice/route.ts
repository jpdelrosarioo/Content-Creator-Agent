import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const DEFAULT_SETTINGS = {
  niche: "Content Creation & Lifestyle",
  tone_guidelines: "Authentic, engaging, concise, and creator-friendly.",
  default_language: "English",
  signature_hashtags: "",
  auto_post_enabled: false,
  timezone: "Asia/Manila",
  morning_briefing_enabled: true,
  morning_briefing_time: "08:00",
};

export async function GET() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({
      authenticated: false,
      settings: DEFAULT_SETTINGS,
    });
  }

  const [{ data: brand }, { data: profile }] = await Promise.all([
    supabase
      .from("brand_profiles")
      .select("niche, tone_guidelines, default_language, signature_hashtags")
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("profiles")
      .select(
        "auto_post_enabled, timezone, morning_briefing_enabled, morning_briefing_time"
      )
      .eq("id", user.id)
      .maybeSingle(),
  ]);

  const settings = { ...DEFAULT_SETTINGS };
  if (brand) {
    settings.niche = brand.niche || settings.niche;
    settings.tone_guidelines =
      brand.tone_guidelines || settings.tone_guidelines;
    settings.default_language =
      brand.default_language || settings.default_language;
    settings.signature_hashtags = (
      (brand.signature_hashtags as string[]) || []
    ).join(" ");
  }
  if (profile) {
    settings.auto_post_enabled = Boolean(profile.auto_post_enabled);
    settings.timezone = profile.timezone || settings.timezone;
    settings.morning_briefing_enabled = Boolean(
      profile.morning_briefing_enabled
    );
    if (profile.morning_briefing_time) {
      settings.morning_briefing_time = String(
        profile.morning_briefing_time
      ).slice(0, 5);
    }
  }

  return NextResponse.json({
    authenticated: true,
    settings,
  });
}

export async function POST(req: Request) {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await req.json()) as {
    niche?: string;
    tone_guidelines?: string;
    default_language?: string;
    signature_hashtags?: string[];
    platform_rules?: Record<string, string>;
    auto_post_enabled?: boolean;
    timezone?: string;
    morning_briefing_enabled?: boolean;
    morning_briefing_time?: string;
  };

  // Preserve existing platform_rules if the caller didn't send an explicit override
  const brandPayload: Record<string, unknown> = {
    user_id: user.id,
    niche: body.niche ?? "Content Creation",
    tone_guidelines: body.tone_guidelines ?? "Authentic and concise",
    default_language: body.default_language ?? "English",
    signature_hashtags: body.signature_hashtags ?? [],
    updated_at: new Date().toISOString(),
  };
  if (body.platform_rules && Object.keys(body.platform_rules).length > 0) {
    brandPayload.platform_rules = body.platform_rules;
  }

  const { error: brandErr } = await supabase
    .from("brand_profiles")
    .upsert(brandPayload, { onConflict: "user_id" });

  if (brandErr) {
    return NextResponse.json({ error: brandErr.message }, { status: 500 });
  }

  const briefingEnabled = Boolean(body.morning_briefing_enabled);
  const briefingTimeFull = body.morning_briefing_time || "08:00:00";
  const briefingHHMM = briefingTimeFull.slice(0, 5);

  const { error: profErr } = await supabase
    .from("profiles")
    .update({
      auto_post_enabled: Boolean(body.auto_post_enabled),
      timezone: body.timezone || "Asia/Manila",
      morning_briefing_enabled: briefingEnabled,
      morning_briefing_time: briefingTimeFull,
      updated_at: new Date().toISOString(),
    })
    .eq("id", user.id);

  if (profErr) {
    return NextResponse.json({ error: profErr.message }, { status: 500 });
  }

  // Sync the Daily Morning Briefing toggle into `agent_routines` so the live crawler actually fires it!
  try {
    const { data: existingRoutine } = await supabase
      .from("agent_routines")
      .select("id")
      .eq("user_id", user.id)
      .eq("name", "Daily Morning Briefing")
      .maybeSingle();

    const briefingInstruction =
      "Check my Google Calendar for today's events, list my pending reminders, and mention any unposted gallery videos ready to publish. Send a crisp morning summary.";

    if (existingRoutine?.id) {
      await supabase
        .from("agent_routines")
        .update({
          schedule_time: briefingHHMM,
          enabled: briefingEnabled,
          instruction: briefingInstruction,
        })
        .eq("id", existingRoutine.id);
    } else if (briefingEnabled) {
      await supabase.from("agent_routines").insert({
        user_id: user.id,
        name: "Daily Morning Briefing",
        trigger_type: "daily_time",
        schedule_time: briefingHHMM,
        instruction: briefingInstruction,
        enabled: true,
      });
    }
  } catch {
    // Ignore if migration 0002_dots_memory_and_routines.sql hasn't been applied yet
  }

  return NextResponse.json({ ok: true });
}
