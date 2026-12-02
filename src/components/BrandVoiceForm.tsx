"use client";

import { useEffect, useRef, useState } from "react";
import { Save } from "lucide-react";
import { useCachedQuery } from "@/lib/client-cache";

export interface AgentSettingsInitial {
  niche: string;
  tone_guidelines: string;
  default_language: string;
  signature_hashtags: string;
  auto_post_enabled: boolean;
  timezone: string;
  morning_briefing_enabled: boolean;
  morning_briefing_time: string;
}

interface BrandVoiceApiResponse {
  authenticated: boolean;
  settings: AgentSettingsInitial;
}

function SettingsSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-2">
          <div className="h-3.5 w-24 rounded-full bg-black/[0.07]" />
          <div className="h-11 w-full rounded-2xl bg-black/[0.05]" />
        </div>
        <div className="space-y-2">
          <div className="h-3.5 w-28 rounded-full bg-black/[0.07]" />
          <div className="h-11 w-full rounded-2xl bg-black/[0.05]" />
        </div>
      </div>

      <div className="space-y-2">
        <div className="h-3.5 w-36 rounded-full bg-black/[0.07]" />
        <div className="h-24 w-full rounded-2xl bg-black/[0.05]" />
      </div>

      <div className="space-y-2">
        <div className="h-3.5 w-32 rounded-full bg-black/[0.07]" />
        <div className="h-11 w-full rounded-2xl bg-black/[0.05]" />
      </div>

      <div className="divide-y divide-black/[0.05] rounded-2xl border border-black/[0.06] bg-[#f5f5f7]/60">
        <div className="flex items-center justify-between gap-4 p-5">
          <div className="space-y-2">
            <div className="h-4 w-36 rounded-full bg-black/[0.09]" />
            <div className="h-3 w-72 max-w-full rounded-full bg-black/[0.05]" />
          </div>
          <div className="h-7 w-12 shrink-0 rounded-full bg-black/[0.09]" />
        </div>
        <div className="flex items-center justify-between gap-4 p-5">
          <div className="space-y-2">
            <div className="h-4 w-40 rounded-full bg-black/[0.09]" />
            <div className="h-3 w-80 max-w-full rounded-full bg-black/[0.05]" />
          </div>
          <div className="h-7 w-12 shrink-0 rounded-full bg-black/[0.09]" />
        </div>
        <div className="grid gap-4 p-5 sm:grid-cols-2">
          <div className="space-y-2">
            <div className="h-3 w-20 rounded-full bg-black/[0.07]" />
            <div className="h-10 w-full rounded-xl bg-white" />
          </div>
          <div className="space-y-2">
            <div className="h-3 w-36 rounded-full bg-black/[0.07]" />
            <div className="h-10 w-full rounded-xl bg-white" />
          </div>
        </div>
      </div>

      <div className="h-10 w-36 rounded-full bg-black/[0.1]" />
    </div>
  );
}

export function BrandVoiceForm() {
  const { data, loading, refresh } = useCachedQuery<BrandVoiceApiResponse>(
    "brand-voice",
    "/api/brand-voice"
  );

  const [niche, setNiche] = useState("Content Creation & Lifestyle");
  const [tone, setTone] = useState(
    "Authentic, engaging, concise, and creator-friendly."
  );
  const [language, setLanguage] = useState("English");
  const [hashtags, setHashtags] = useState("");
  const [autoPost, setAutoPost] = useState(false);
  const [timezone, setTimezone] = useState("Asia/Manila");
  const [briefingEnabled, setBriefingEnabled] = useState(true);
  const [briefingTime, setBriefingTime] = useState("08:00");
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const toneRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const el = toneRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [tone, loading]);

  useEffect(() => {
    if (!data?.settings || dirty) return;
    const s = data.settings;
    setNiche(s.niche);
    setTone(s.tone_guidelines);
    setLanguage(s.default_language);
    setHashtags(s.signature_hashtags);
    setAutoPost(s.auto_post_enabled);
    setTimezone(s.timezone);
    setBriefingEnabled(s.morning_briefing_enabled);
    setBriefingTime(s.morning_briefing_time);
  }, [data, dirty]);

  if (loading && !data) {
    return <SettingsSkeleton />;
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/brand-voice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          niche,
          tone_guidelines: tone,
          default_language: language,
          signature_hashtags: hashtags
            .split(/\s+/)
            .map((h) => h.trim())
            .filter(Boolean),
          auto_post_enabled: autoPost,
          timezone,
          morning_briefing_enabled: briefingEnabled,
          morning_briefing_time: `${briefingTime}:00`,
        }),
      });
      const payload = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(payload.error || "Failed to save settings");
      setDirty(false);
      setFeedback(
        "Saved! Your Telegram agent will use these settings on the very next message."
      );
      void refresh();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Error saving settings");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSave} className="space-y-6">
      {feedback && (
        <div className="rounded-2xl border border-black/[0.08] bg-[#f5f5f7] px-4 py-3 text-[13px] text-[#1d1d1f]">
          {feedback}
        </div>
      )}

      <div className="grid gap-5 sm:grid-cols-2">
        <label className="block space-y-2 text-[13px]">
          <span className="font-medium text-[#515154]">Creator Niche</span>
          <input
            value={niche}
            onChange={(e) => {
              setDirty(true);
              setNiche(e.target.value);
            }}
            className="w-full rounded-2xl border border-black/[0.1] bg-[#f5f5f7]/60 px-4 py-2.5 text-[13.5px] text-[#1d1d1f] transition focus:border-black/30 focus:bg-white focus:outline-none"
          />
        </label>

        <label className="block space-y-2 text-[13px]">
          <span className="font-medium text-[#515154]">Default Language</span>
          <input
            value={language}
            onChange={(e) => {
              setDirty(true);
              setLanguage(e.target.value);
            }}
            placeholder="e.g. English, Taglish, Spanish"
            className="w-full rounded-2xl border border-black/[0.1] bg-[#f5f5f7]/60 px-4 py-2.5 text-[13.5px] text-[#1d1d1f] transition focus:border-black/30 focus:bg-white focus:outline-none"
          />
        </label>
      </div>

      <label className="block space-y-2 text-[13px]">
        <span className="font-medium text-[#515154]">
          Tone &amp; Style Guidelines
        </span>
        <textarea
          ref={toneRef}
          rows={2}
          value={tone}
          onChange={(e) => {
            setDirty(true);
            setTone(e.target.value);
          }}
          className="w-full resize-none overflow-hidden rounded-2xl border border-black/[0.1] bg-[#f5f5f7]/60 px-4 py-3 text-[13.5px] leading-relaxed text-[#1d1d1f] transition focus:border-black/30 focus:bg-white focus:outline-none"
        />
      </label>

      <label className="block space-y-2 text-[13px]">
        <span className="font-medium text-[#515154]">Signature Hashtags</span>
        <input
          value={hashtags}
          onChange={(e) => {
            setDirty(true);
            setHashtags(e.target.value);
          }}
          placeholder="#creator #ai #productivity"
          className="w-full rounded-2xl border border-black/[0.1] bg-[#f5f5f7]/60 px-4 py-2.5 text-[13.5px] text-[#1d1d1f] transition focus:border-black/30 focus:bg-white focus:outline-none"
        />
      </label>

      <div className="divide-y divide-black/[0.06] rounded-2xl border border-black/[0.08] bg-[#f5f5f7]/50">
        <div className="flex items-center justify-between gap-4 p-5">
          <div>
            <p className="text-[14px] font-medium text-[#1d1d1f]">
              Hands-Free Auto-Post
            </p>
            <p className="mt-0.5 text-[12.5px] text-[#6e6e73]">
              Skip the 1-tap Telegram approval button and publish immediately on
              command.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={autoPost}
            onClick={() => {
              setDirty(true);
              setAutoPost(!autoPost);
            }}
            className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors duration-200 ${
              autoPost ? "bg-[#1d1d1f]" : "bg-black/[0.15]"
            }`}
          >
            <span
              className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform duration-200 ${
                autoPost ? "translate-x-6" : "translate-x-1"
              }`}
            />
          </button>
        </div>

        <div className="flex items-center justify-between gap-4 p-5">
          <div>
            <p className="text-[14px] font-medium text-[#1d1d1f]">
              Daily Morning Briefing
            </p>
            <p className="mt-0.5 text-[12.5px] text-[#6e6e73]">
              Send today&apos;s Google Calendar events, reminders, and scheduled
              posts in Telegram.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={briefingEnabled}
            onClick={() => {
              setDirty(true);
              setBriefingEnabled(!briefingEnabled);
            }}
            className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors duration-200 ${
              briefingEnabled ? "bg-[#1d1d1f]" : "bg-black/[0.15]"
            }`}
          >
            <span
              className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform duration-200 ${
                briefingEnabled ? "translate-x-6" : "translate-x-1"
              }`}
            />
          </button>
        </div>

        <div className="grid gap-4 p-5 sm:grid-cols-2">
          <label className="block space-y-1.5 text-[12.5px]">
            <span className="font-medium text-[#6e6e73]">Timezone</span>
            <input
              value={timezone}
              onChange={(e) => {
                setDirty(true);
                setTimezone(e.target.value);
              }}
              className="w-full rounded-xl border border-black/[0.1] bg-white px-3.5 py-2 text-[13px] text-[#1d1d1f] focus:border-black/30 focus:outline-none"
            />
          </label>

          <label className="block space-y-1.5 text-[12.5px]">
            <span className="font-medium text-[#6e6e73]">
              Morning Briefing Time
            </span>
            <input
              type="time"
              value={briefingTime}
              onChange={(e) => {
                setDirty(true);
                setBriefingTime(e.target.value);
              }}
              className="w-full rounded-xl border border-black/[0.1] bg-white px-3.5 py-2 text-[13px] text-[#1d1d1f] focus:border-black/30 focus:outline-none"
            />
          </label>
        </div>
      </div>

      <button
        type="submit"
        disabled={saving}
        className="inline-flex items-center gap-2 rounded-full bg-[#1d1d1f] px-6 py-2.5 text-[13px] font-semibold text-white transition-all duration-150 hover:scale-[1.02] hover:bg-black active:scale-[0.98] disabled:opacity-50"
      >
        <Save className="h-3.5 w-3.5" />
        {saving ? "Saving..." : "Save Settings"}
      </button>
    </form>
  );
}
