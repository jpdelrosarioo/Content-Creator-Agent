"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";

type PlatformKey =
  | "Instagram"
  | "TikTok"
  | "YouTube"
  | "LinkedIn"
  | "X"
  | "Facebook";

interface GallerySample {
  id: string;
  number: string;
  title: string;
  source: "Google Drive" | "Telegram Vault";
  aspectLabel: string;
  image: string;
  voicePrompt: string;
  captions: Record<PlatformKey, { text: string; tags: string }>;
}

const PLATFORMS: PlatformKey[] = [
  "Instagram",
  "TikTok",
  "YouTube",
  "LinkedIn",
  "X",
  "Facebook",
];

const PLATFORM_FORMATS: { name: string; format: string }[] = [
  { name: "Instagram", format: "Reels & Feed" },
  { name: "TikTok", format: "Vertical Video" },
  { name: "YouTube", format: "Shorts & Studio" },
  { name: "LinkedIn", format: "Posts & Media" },
  { name: "X", format: "Posts & Threads" },
  { name: "Facebook", format: "Pages & Reels" },
];

const HERO_SLIDES = [
  {
    id: "instagram",
    platform: "Instagram",
    image: "/landing/hero-social-posting.jpg",
    alt: "Creator holding a smartphone browsing a live Instagram post",
    voicePrompt: '"Post #1 to Instagram for golden hour"',
    meta: "Reels & Feed · Ready",
  },
  {
    id: "tiktok",
    platform: "TikTok",
    image: "/landing/hero-social-tiktok.jpg",
    alt: "Creator holding a smartphone reviewing drafts and videos in TikTok Studio",
    voicePrompt: '"Post #2 to TikTok with a travel hook"',
    meta: "Vertical Clip · Ready",
  },
  {
    id: "youtube",
    platform: "YouTube",
    image: "/landing/hero-social-youtube.jpg",
    alt: "Person holding a smartphone browsing YouTube and YouTube Shorts",
    voicePrompt: '"Publish #3 to YouTube Shorts at 6 PM"',
    meta: "Studio & Shorts · Ready",
  },
  {
    id: "linkedin",
    platform: "LinkedIn",
    image: "/landing/hero-social-linkedin.jpg",
    alt: "Creator reviewing their LinkedIn profile and post analytics on a laptop",
    voicePrompt: '"Schedule #4 across LinkedIn and X for 9 AM"',
    meta: "Multi-Platform · Ready",
  },
] as const;

const GALLERY_SAMPLES: GallerySample[] = [
  {
    id: "sample-1",
    number: "01",
    title: "Morning Pour-Over",
    source: "Google Drive",
    aspectLabel: "Reel · 4K",
    image: "/landing/sample-01-lifestyle.jpg",
    voicePrompt: "Post #1 to Instagram and TikTok with a calm morning vibe.",
    captions: {
      Instagram: {
        text: "Slow mornings hit different when the light hits the counter just right. Pour, breathe, create.",
        tags: "#MorningRitual #CreatorLife #MinimalStudio #CoffeeAesthetic",
      },
      TikTok: {
        text: "POV: 7:15 AM before the inbox opens. One iced pour-over and we're locked in for shoot day.",
        tags: "#MorningVlog #IcedCoffee #CreatorRoutine #Aesthetic",
      },
      YouTube: {
        text: "My 5-Minute Morning Coffee Routine Before Filming | Minimal Studio Setup",
        tags: "#Shorts #MorningRoutine #ContentCreator",
      },
      LinkedIn: {
        text: "Consistent creative output starts before you open your laptop. Protecting the first 20 minutes of the day changes everything.",
        tags: "#CreatorEconomy #CreativeWorkflow #Focus",
      },
      X: {
        text: "7:15 AM sunlight + iced pour-over = best creative window of the day.",
        tags: "#CreatorLife #Minimalism",
      },
      Facebook: {
        text: "Starting the week slow with a fresh iced pour-over before diving into today's edits. What's in your cup this morning?",
        tags: "#MorningCoffee #BehindTheScenes",
      },
    },
  },
  {
    id: "sample-2",
    number: "02",
    title: "Minimalist Desk",
    source: "Telegram Vault",
    aspectLabel: "Carousel · HD",
    image: "/landing/sample-02-studio.jpg",
    voicePrompt: "Share #2 on LinkedIn and X highlighting my clean desk workflow.",
    captions: {
      Instagram: {
        text: "Less clutter on the desk, more clarity in the edit. Keeping only the essentials in frame.",
        tags: "#DeskSetup #MinimalWorkspace #StudioTour #CreatorGear",
      },
      TikTok: {
        text: "Stripped my entire studio desk down to 4 tools and my weekly output doubled.",
        tags: "#DeskTour #MinimalSetup #Productivity #CreatorTips",
      },
      YouTube: {
        text: "Minimalist Creator Desk Tour 2026 | Everything I Actually Use Daily",
        tags: "#DeskSetup #TechMinimalism #Shorts",
      },
      LinkedIn: {
        text: "Environment shapes execution. Simplifying our studio setup removed friction from recording, reviewing, and shipping content every week.",
        tags: "#DesignSystems #CreatorWorkflow #Productivity",
      },
      X: {
        text: "One laptop, one mic, zero cable clutter. Simple setups ship faster.",
        tags: "#DeskSetup #BuildInPublic",
      },
      Facebook: {
        text: "A quick look at today's studio workspace. Clean lines, natural light, and ready to record the next episode.",
        tags: "#Workspace #CreatorStudio",
      },
    },
  },
  {
    id: "sample-3",
    number: "03",
    title: "Coastal Frame",
    source: "Google Drive",
    aspectLabel: "Clip · 60fps",
    image: "/landing/sample-03-travel.jpg",
    voicePrompt: "Schedule #3 across YouTube and Instagram for 6 PM golden hour.",
    captions: {
      Instagram: {
        text: "Chasing clean lines and golden light by the coast. Some frames need zero color grading.",
        tags: "#GoldenHour #ArchitecturalTravel #CoastalVibes #VisualStorytelling",
      },
      TikTok: {
        text: "Wait for the golden hour reflection on the water. Shot this in 10 seconds on the walk back.",
        tags: "#TravelVlog #GoldenHour #Cinematography #Coastal",
      },
      YouTube: {
        text: "Golden Hour by the Coast | Minimalist Travel Vlog Frame",
        tags: "#TravelShorts #GoldenHour #Filmmaking",
      },
      LinkedIn: {
        text: "Stepping away from the screen for a weekend by the coast always brings back the sharpest creative ideas.",
        tags: "#CreativeDirection #Travel #Storytelling",
      },
      X: {
        text: "Golden hour light + clean coastal architecture. Still my favorite palette.",
        tags: "#Photography #Travel",
      },
      Facebook: {
        text: "Caught the last ten minutes of golden hour overlooking the water today. Nature never misses.",
        tags: "#GoldenHour #CoastalViews",
      },
    },
  },
];

const CAPABILITIES = [
  {
    index: "01",
    title: "Telegram Voice Control",
    description:
      "Send a voice note or short message in Telegram. Specify which clip to post, where it goes, and when to schedule it.",
  },
  {
    index: "02",
    title: "Numbered Media Gallery",
    description:
      "Google Drive folders and your Telegram Media Vault stay indexed as #01, #02, #03 so you can reference any asset by number.",
  },
  {
    index: "03",
    title: "Platform-Native Writing",
    description:
      "Inspects video frames and audio to write platform-specific hooks, titles, captions, and tags tuned to your brand voice.",
  },
  {
    index: "04",
    title: "Six-Channel Publishing",
    description:
      "Publish directly to Instagram, TikTok, YouTube, LinkedIn, X, and Facebook from one request without re-uploading.",
  },
  {
    index: "05",
    title: "One-Tap Telegram Approval",
    description:
      "Review every generated caption inside Telegram with an Approve & Post button, or enable scheduled hands-free publishing.",
  },
  {
    index: "06",
    title: "Calendar & Shoot Reminders",
    description:
      "Create Google Calendar production blocks by voice and receive automated Telegram reminders ahead of every deadline.",
  },
];

const WORKFLOW_STEPS = [
  {
    step: "01",
    title: "Connect your accounts",
    description:
      "Link your Telegram bot, Google Drive folder, Google Calendar, and social channels once inside the workspace.",
  },
  {
    step: "02",
    title: "Send a voice note",
    description:
      'Say "Post #1 to Instagram and TikTok at 6 PM." DBOT inspects the clip and drafts tailored copy for each feed.',
  },
  {
    step: "03",
    title: "Approve in Telegram",
    description:
      "Check the preview directly in your chat thread, tap Approve & Post, and DBOT handles publishing across every channel.",
  },
];

function Reveal({
  children,
  className = "",
  delay = 0,
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          observer.unobserve(el);
        }
      },
      { threshold: 0.08, rootMargin: "0px 0px -32px 0px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      style={{ transitionDelay: `${delay}ms` }}
      className={`transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        visible ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0"
      } ${className}`}
    >
      {children}
    </div>
  );
}

export function LandingPage() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [heroSlideIndex, setHeroSlideIndex] = useState(0);
  const [isHeroResetting, setIsHeroResetting] = useState(false);
  const [activeSampleId, setActiveSampleId] = useState<string>(
    GALLERY_SAMPLES[0].id
  );
  const [activePlatform, setActivePlatform] =
    useState<PlatformKey>("Instagram");

  useEffect(() => {
    let cancelled = false;
    const supabase = createBrowserSupabaseClient();

    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (!session || cancelled) {
        if (!cancelled) setIsAuthenticated(false);
        return;
      }
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!cancelled) {
        setIsAuthenticated(Boolean(user));
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setIsAuthenticated(Boolean(session?.user));
    });

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, []);

  const loginHref = isAuthenticated ? "/connections" : "/login";
  const signupHref = loginHref;

  useEffect(() => {
    const interval = window.setInterval(() => {
      setHeroSlideIndex((prev) =>
        prev >= HERO_SLIDES.length ? 1 : prev + 1
      );
    }, 5000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    if (heroSlideIndex !== HERO_SLIDES.length) return;
    const resetTimer = window.setTimeout(() => {
      setIsHeroResetting(true);
      setHeroSlideIndex(0);
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          setIsHeroResetting(false);
        });
      });
    }, 720);
    return () => window.clearTimeout(resetTimer);
  }, [heroSlideIndex]);

  const activeHeroIndex = heroSlideIndex % HERO_SLIDES.length;
  const activeHeroSlide = HERO_SLIDES[activeHeroIndex];

  const activeSample =
    GALLERY_SAMPLES.find((s) => s.id === activeSampleId) ?? GALLERY_SAMPLES[0];
  const activeCaption = activeSample.captions[activePlatform];

  return (
    <div className="min-h-screen bg-white text-[#111111] selection:bg-[#111111] selection:text-white">
      {/* Top Navigation */}
      <header className="sticky top-0 z-50 border-b border-zinc-200/80 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 w-full max-w-[1200px] items-center justify-between px-5 sm:px-8">
          <a href="#top" className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center">
              <Image
                src="/logo.png"
                alt="DBOT logo"
                width={28}
                height={28}
                className="h-full w-full object-contain"
                priority
              />
            </div>
            <span className="font-brand text-[20px] font-bold uppercase leading-none tracking-[0.06em] text-[#111111]">
              DBOT
            </span>
          </a>

          <nav className="hidden items-center gap-8 text-[13.5px] font-medium text-zinc-500 md:flex">
            <a
              href="#capabilities"
              className="transition-colors hover:text-[#111111]"
            >
              Product
            </a>
            <a
              href="#live-gallery"
              className="transition-colors hover:text-[#111111]"
            >
              Samples
            </a>
            <a
              href="#workflow"
              className="transition-colors hover:text-[#111111]"
            >
              Workflow
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <Link
              href={loginHref}
              prefetch={isAuthenticated}
              className="rounded-lg px-3.5 py-2 text-[13.5px] font-medium text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-[#111111]"
            >
              Log in
            </Link>
            <Link
              href={signupHref}
              prefetch={isAuthenticated}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#111111] px-4 py-2 text-[13.5px] font-medium text-white transition-colors hover:bg-zinc-800"
            >
              Start free
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      <main id="top">
        {/* Editorial Hero */}
        <section className="mx-auto w-full max-w-[1200px] px-5 pb-16 pt-14 sm:px-8 sm:pb-24 sm:pt-20">
          <div className="grid gap-8 lg:grid-cols-12 lg:items-end">
            <div className="lg:col-span-7">
              <h1 className="font-brand text-[44px] font-bold leading-[0.98] tracking-[-0.04em] text-[#111111] sm:text-[60px] lg:text-[72px]">
                Voice to feed.
                <br />
                Six platforms, one note.
              </h1>
            </div>

            <div className="lg:col-span-5 lg:pb-1">
              <p className="text-[16px] leading-[1.6] text-zinc-600 sm:text-[17px]">
                Turn a Telegram voice note into tailored posts across Instagram,
                TikTok, YouTube, LinkedIn, X, and Facebook. Synced with your
                numbered media library and approved in one tap.
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <Link
                  href={loginHref}
                  prefetch={isAuthenticated}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#111111] px-5 py-2.5 text-[14px] font-medium text-white transition-colors hover:bg-zinc-800"
                >
                  Start free
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <a
                  href="#live-gallery"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-5 py-2.5 text-[14px] font-medium text-[#111111] transition-colors hover:border-zinc-300 hover:bg-zinc-50"
                >
                  See live samples
                </a>
              </div>
            </div>
          </div>

          {/* Hero Showcase Frame (5s Auto-Swipe Carousel) */}
          <Reveal className="mt-12 sm:mt-14">
            <div className="overflow-hidden rounded-2xl border border-zinc-200/90 bg-zinc-50">
              <div className="relative aspect-[16/9] w-full overflow-hidden bg-zinc-100">
                <div
                  className={`flex h-full w-full ${
                    isHeroResetting
                      ? "transition-none"
                      : "transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
                  }`}
                  style={{ transform: `translateX(-${heroSlideIndex * 100}%)` }}
                >
                  {[...HERO_SLIDES, HERO_SLIDES[0]].map((slide, idx) => (
                    <div
                      key={`${slide.id}-${idx}`}
                      className="relative h-full w-full shrink-0"
                    >
                      <Image
                        src={slide.image}
                        alt={slide.alt}
                        fill
                        priority
                        unoptimized
                        sizes="(max-width: 1200px) 100vw, 1200px"
                        className="object-cover"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Clean Architectural Status & Slide Switcher Bar */}
              <div className="grid grid-cols-1 border-t border-zinc-200 bg-white sm:grid-cols-12">
                <div className="flex items-center gap-3 px-5 py-3.5 sm:col-span-7 sm:border-r sm:border-zinc-200">
                  <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-zinc-400">
                    0{activeHeroIndex + 1} / 0{HERO_SLIDES.length}
                  </span>
                  <span className="h-3.5 w-px bg-zinc-200" />
                  <p className="truncate text-[13px] font-medium text-[#111111]">
                    {activeHeroSlide.voicePrompt}
                  </p>
                </div>

                <div className="flex items-center justify-between border-t border-zinc-200 px-5 py-3 sm:col-span-5 sm:border-t-0">
                  <span className="text-[12.5px] font-medium text-zinc-500">
                    {activeHeroSlide.platform}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {HERO_SLIDES.map((slide, idx) => {
                      const isCurrent = idx === activeHeroIndex;
                      return (
                        <button
                          key={slide.id}
                          type="button"
                          aria-label={`Show ${slide.platform} slide`}
                          onClick={() => {
                            setIsHeroResetting(false);
                            setHeroSlideIndex(idx);
                          }}
                          className={`h-1.5 rounded-full transition-all duration-300 ${
                            isCurrent
                              ? "w-7 bg-[#111111]"
                              : "w-2 bg-zinc-200 hover:bg-zinc-400"
                          }`}
                        />
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </Reveal>
        </section>

        {/* Architectural Platform Strip */}
        <section
          id="platforms"
          className="scroll-mt-20 border-y border-zinc-200 bg-[#fafafa]"
        >
          <div className="mx-auto w-full max-w-[1200px] px-5 sm:px-8">
            <div className="grid grid-cols-2 divide-y divide-zinc-200 sm:grid-cols-3 lg:grid-cols-6 lg:divide-x lg:divide-y-0">
              {PLATFORM_FORMATS.map((item) => (
                <div key={item.name} className="px-4 py-5 lg:py-6">
                  <p className="text-[14px] font-semibold text-[#111111]">
                    {item.name}
                  </p>
                  <p className="mt-0.5 text-[12px] text-zinc-500">
                    {item.format}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Capabilities — Hairline Architectural Grid */}
        <section
          id="capabilities"
          className="scroll-mt-20 mx-auto w-full max-w-[1200px] px-5 py-20 sm:px-8 sm:py-28"
        >
          <Reveal className="grid gap-6 lg:grid-cols-12 lg:items-end">
            <div className="lg:col-span-7">
              <p className="font-mono text-[11.5px] uppercase tracking-[0.14em] text-zinc-400">
                Product
              </p>
              <h2 className="font-brand mt-3 text-[34px] font-bold leading-[1.06] tracking-[-0.03em] text-[#111111] sm:text-[44px]">
                Built for creators who would rather shoot than manage tabs.
              </h2>
            </div>
            <p className="text-[15px] leading-[1.6] text-zinc-600 lg:col-span-5">
              Keep your camera rolling. DBOT indexes your raw footage, writes
              each platform caption in your tone, and schedules posts from a
              single chat thread.
            </p>
          </Reveal>

          <Reveal className="mt-12">
            <div className="grid grid-cols-1 gap-px overflow-hidden rounded-2xl border border-zinc-200 bg-zinc-200 sm:grid-cols-2 lg:grid-cols-3">
              {CAPABILITIES.map((item) => (
                <div
                  key={item.index}
                  className="flex flex-col justify-between bg-white p-7 transition-colors hover:bg-[#fafafa] sm:p-8"
                >
                  <span className="font-mono text-[12px] font-medium text-zinc-400">
                    {item.index}
                  </span>
                  <div className="mt-8">
                    <h3 className="text-[17px] font-semibold tracking-[-0.015em] text-[#111111]">
                      {item.title}
                    </h3>
                    <p className="mt-2 text-[14px] leading-[1.6] text-zinc-600">
                      {item.description}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </Reveal>
        </section>

        {/* Interactive Live Samples */}
        <section
          id="live-gallery"
          className="scroll-mt-20 border-y border-zinc-200 bg-[#fafafa] py-20 sm:py-28"
        >
          <div className="mx-auto w-full max-w-[1200px] px-5 sm:px-8">
            <Reveal className="grid gap-6 lg:grid-cols-12 lg:items-end">
              <div className="lg:col-span-7">
                <p className="font-mono text-[11.5px] uppercase tracking-[0.14em] text-zinc-400">
                  Live Samples
                </p>
                <h2 className="font-brand mt-3 text-[34px] font-bold leading-[1.06] tracking-[-0.03em] text-[#111111] sm:text-[44px]">
                  Pick a clip. Switch the channel.
                </h2>
              </div>
              <p className="text-[15px] leading-[1.6] text-zinc-600 lg:col-span-5">
                Every synced clip gets a short index (#01, #02, #03). Select a
                sample below and switch platforms to see how copy adapts.
              </p>
            </Reveal>

            {/* Compact Numbered Sample Selector */}
            <div className="mt-10 grid gap-3 md:grid-cols-3">
              {GALLERY_SAMPLES.map((sample) => {
                const selected = sample.id === activeSample.id;
                return (
                  <button
                    key={sample.id}
                    type="button"
                    onClick={() => setActiveSampleId(sample.id)}
                    className={`group flex items-center gap-4 rounded-xl border p-3 text-left transition-all ${
                      selected
                        ? "border-[#111111] bg-white shadow-[0_1px_3px_rgba(0,0,0,0.06)]"
                        : "border-zinc-200 bg-white/70 hover:border-zinc-300 hover:bg-white"
                    }`}
                  >
                    <div className="relative h-16 w-20 shrink-0 overflow-hidden rounded-lg bg-zinc-100">
                      <Image
                        src={sample.image}
                        alt={sample.title}
                        fill
                        sizes="80px"
                        className="object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span
                          className={`font-mono text-[11px] font-semibold ${
                            selected ? "text-[#111111]" : "text-zinc-400"
                          }`}
                        >
                          #{sample.number}
                        </span>
                        <span className="text-[11.5px] text-zinc-400">
                          {sample.source}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-[14.5px] font-semibold text-[#111111]">
                        {sample.title}
                      </p>
                      <p className="text-[12px] text-zinc-500">
                        {sample.aspectLabel}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Split Preview Workspace */}
            <Reveal className="mt-5">
              <div className="grid overflow-hidden rounded-2xl border border-zinc-200 bg-white lg:grid-cols-12">
                {/* Left: Selected Frame + Command Bar */}
                <div className="flex flex-col border-b border-zinc-200 lg:col-span-5 lg:border-b-0 lg:border-r">
                  <div className="relative min-h-[260px] flex-1 bg-zinc-100">
                    <Image
                      src={activeSample.image}
                      alt={activeSample.title}
                      fill
                      sizes="(max-width: 1024px) 100vw, 480px"
                      className="object-cover"
                    />
                  </div>
                  <div className="border-t border-zinc-200 bg-[#fafafa] px-5 py-4">
                    <p className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-zinc-400">
                      Voice Note · #{activeSample.number}
                    </p>
                    <p className="mt-1 text-[13.5px] font-medium text-[#111111]">
                      &ldquo;{activeSample.voicePrompt}&rdquo;
                    </p>
                  </div>
                </div>

                {/* Right: Underline Platform Tabs + Stable Caption Output */}
                <div className="flex flex-col justify-between lg:col-span-7">
                  <div>
                    {/* Underline Tabs */}
                    <div className="flex flex-wrap items-center gap-x-1 border-b border-zinc-200 px-5 pt-2 sm:px-7">
                      {PLATFORMS.map((platform) => {
                        const isActive = platform === activePlatform;
                        return (
                          <button
                            key={platform}
                            type="button"
                            onClick={() => setActivePlatform(platform)}
                            className={`relative px-3 py-3 text-[13px] font-medium transition-colors ${
                              isActive
                                ? "text-[#111111]"
                                : "text-zinc-500 hover:text-[#111111]"
                            }`}
                          >
                            {platform}
                            {isActive && (
                              <span className="absolute inset-x-3 bottom-0 h-[2px] bg-[#111111]" />
                            )}
                          </button>
                        );
                      })}
                    </div>

                    {/* Fixed-Height Output Area */}
                    <div className="p-6 sm:p-8">
                      <div className="flex items-center justify-between text-[12px] text-zinc-400">
                        <span className="font-mono uppercase tracking-[0.08em]">
                          {activePlatform} Draft
                        </span>
                        <span>Tone: Direct</span>
                      </div>

                      <div className="mt-4 flex min-h-[172px] flex-col justify-between rounded-xl border border-zinc-200/80 bg-[#fafafa] p-5 sm:min-h-[152px]">
                        <p className="text-[15px] leading-[1.65] text-[#111111]">
                          {activeCaption.text}
                        </p>
                        <p className="mt-4 font-mono text-[12.5px] text-zinc-500">
                          {activeCaption.tags}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Stable Footer Bar */}
                  <div className="flex flex-col gap-3 border-t border-zinc-200 px-6 py-4 sm:min-h-[64px] sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-8">
                    <p className="min-w-0 text-[12.5px] leading-[1.45] text-zinc-500">
                      Previewing {activePlatform} output. Sign in to connect
                      your own gallery.
                    </p>
                    <Link
                      href={loginHref}
                      prefetch={isAuthenticated}
                      className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-lg bg-[#111111] px-4 py-2 text-[12.5px] font-medium text-white transition-colors hover:bg-zinc-800 sm:self-auto"
                    >
                      Try with your media
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              </div>
            </Reveal>
          </div>
        </section>

        {/* Workflow — Clean Horizontal Sequence */}
        <section
          id="workflow"
          className="scroll-mt-20 mx-auto w-full max-w-[1200px] px-5 py-20 sm:px-8 sm:py-28"
        >
          <Reveal className="max-w-[540px]">
            <p className="font-mono text-[11.5px] uppercase tracking-[0.14em] text-zinc-400">
              Workflow
            </p>
            <h2 className="font-brand mt-3 text-[34px] font-bold leading-[1.06] tracking-[-0.03em] text-[#111111] sm:text-[44px]">
              Raw clip to published in three steps.
            </h2>
          </Reveal>

          <Reveal className="mt-12">
            <div className="grid divide-y divide-zinc-200 border-y border-zinc-200 md:grid-cols-3 md:divide-x md:divide-y-0">
              {WORKFLOW_STEPS.map((item) => (
                <div
                  key={item.step}
                  className="py-8 md:px-8 md:py-10 md:first:pl-0 md:last:pr-0"
                >
                  <span className="font-brand text-[32px] font-bold tracking-[-0.04em] text-zinc-300">
                    {item.step}
                  </span>
                  <h3 className="mt-5 text-[18px] font-semibold tracking-[-0.015em] text-[#111111]">
                    {item.title}
                  </h3>
                  <p className="mt-2.5 text-[14.5px] leading-[1.6] text-zinc-600">
                    {item.description}
                  </p>
                </div>
              ))}
            </div>
          </Reveal>
        </section>

        {/* High-Contrast Editorial CTA */}
        <section className="mx-auto w-full max-w-[1200px] px-5 pb-20 sm:px-8 sm:pb-24">
          <Reveal>
            <div className="grid gap-8 rounded-2xl bg-[#111111] px-7 py-12 text-white sm:px-12 sm:py-16 lg:grid-cols-12 lg:items-center">
              <div className="lg:col-span-7">
                <h2 className="font-brand text-[32px] font-bold leading-[1.06] tracking-[-0.03em] sm:text-[42px]">
                  Run your entire publishing queue from Telegram.
                </h2>
                <p className="mt-3 max-w-[480px] text-[15px] leading-[1.6] text-zinc-400">
                  Connect Google Drive, your Telegram bot, and your social
                  channels in minutes.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 lg:col-span-5 lg:justify-end">
                <Link
                  href={loginHref}
                  prefetch={isAuthenticated}
                  className="inline-flex items-center gap-2 rounded-lg bg-white px-5 py-3 text-[14px] font-medium text-[#111111] transition-colors hover:bg-zinc-200"
                >
                  Create account
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/connections"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-5 py-3 text-[14px] font-medium text-white transition-colors hover:border-white/30 hover:bg-white/5"
                >
                  Open dashboard
                  <ArrowUpRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
          </Reveal>
        </section>
      </main>

      {/* Restrained Footer */}
      <footer className="border-t border-zinc-200 bg-white">
        <div className="mx-auto w-full max-w-[1200px] px-5 py-12 sm:px-8">
          <div className="grid gap-10 md:grid-cols-12">
            <div className="md:col-span-5">
              <a href="#top" className="inline-flex items-center gap-2.5">
                <Image
                  src="/logo.png"
                  alt="DBOT logo"
                  width={24}
                  height={24}
                  className="object-contain"
                />
                <span className="font-brand text-[18px] font-bold uppercase tracking-[0.06em] text-[#111111]">
                  DBOT
                </span>
              </a>
              <p className="mt-3 max-w-[320px] text-[13.5px] leading-[1.6] text-zinc-500">
                Voice-first publishing for creators. Indexed media, brand-voice
                captions, and six-platform distribution from Telegram.
              </p>
            </div>

            <div className="md:col-span-2">
              <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-zinc-400">
                Product
              </p>
              <ul className="mt-3.5 space-y-2.5 text-[13.5px] text-zinc-600">
                <li>
                  <a href="#capabilities" className="hover:text-[#111111]">
                    Capabilities
                  </a>
                </li>
                <li>
                  <a href="#live-gallery" className="hover:text-[#111111]">
                    Live Samples
                  </a>
                </li>
                <li>
                  <a href="#workflow" className="hover:text-[#111111]">
                    Workflow
                  </a>
                </li>
                <li>
                  <a href="#platforms" className="hover:text-[#111111]">
                    Platforms
                  </a>
                </li>
              </ul>
            </div>

            <div className="md:col-span-2">
              <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-zinc-400">
                Workspace
              </p>
              <ul className="mt-3.5 space-y-2.5 text-[13.5px] text-zinc-600">
                <li>
                  <Link
                    href={loginHref}
                    prefetch={isAuthenticated}
                    className="hover:text-[#111111]"
                  >
                    Log in
                  </Link>
                </li>
                <li>
                  <Link href="/connections" className="hover:text-[#111111]">
                    Connections
                  </Link>
                </li>
                <li>
                  <Link href="/gallery" className="hover:text-[#111111]">
                    Live Gallery
                  </Link>
                </li>
                <li>
                  <Link href="/brand-voice" className="hover:text-[#111111]">
                    Agent Settings
                  </Link>
                </li>
              </ul>
            </div>

            <div className="md:col-span-3">
              <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-zinc-400">
                Legal
              </p>
              <ul className="mt-3.5 space-y-2.5 text-[13.5px] text-zinc-600">
                <li>
                  <Link href="/privacy" className="hover:text-[#111111]">
                    Privacy Policy
                  </Link>
                </li>
                <li>
                  <Link href="/terms" className="hover:text-[#111111]">
                    Terms of Service
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-10 flex flex-col items-start justify-between gap-3 border-t border-zinc-200 pt-6 text-[12.5px] text-zinc-400 sm:flex-row sm:items-center">
            <p>&copy; {new Date().getFullYear()} DBOT. All rights reserved.</p>
            <div className="flex items-center gap-5">
              <Link href="/privacy" className="hover:text-[#111111]">
                Privacy Policy
              </Link>
              <Link href="/terms" className="hover:text-[#111111]">
                Terms of Service
              </Link>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
