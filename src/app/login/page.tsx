"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";

const INCLUDED_ITEMS = [
  "Auto-connects Google Drive & Photos",
  "Syncs Google Calendar shoot reminders",
  "Remembers your session across tabs",
];

export default function LoginPage() {
  const router = useRouter();
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const errParam = params.get("error");
    if (errParam) {
      setError(
        errParam === "access_denied"
          ? "Google sign-in was cancelled."
          : errParam
      );
    }

    let cancelled = false;
    const supabase = createBrowserSupabaseClient();
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (!session || cancelled) return;
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user && !cancelled) {
        router.replace("/connections");
      }
    });

    return () => {
      cancelled = true;
    };
  }, [router]);

  function handleGoogleSignIn() {
    if (googleLoading) return;
    setGoogleLoading(true);
    setError(null);
    window.location.href = "/api/oauth/google";
  }

  return (
    <div className="min-h-screen bg-white text-[#111111] selection:bg-[#111111] selection:text-white">
      <div className="mx-auto grid min-h-screen w-full max-w-[1360px] lg:grid-cols-12">
        {/* Left: Editorial Sign-In Column */}
        <div className="flex flex-col justify-between px-6 py-8 sm:px-12 lg:col-span-6 lg:px-16 lg:py-12">
          {/* Top Bar */}
          <div className="flex items-center justify-between">
            <Link href="/" className="inline-flex items-center gap-2.5">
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
            </Link>

            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-[13px] font-medium text-zinc-500 transition-colors hover:text-[#111111]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back
            </Link>
          </div>

          {/* Main Auth Content */}
          <div className="my-14 max-w-[420px]">
            <p className="font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-zinc-400">
              Workspace Access
            </p>
            <h1 className="font-brand mt-3 text-[38px] font-bold leading-[1.04] tracking-[-0.035em] text-[#111111] sm:text-[46px]">
              One sign-in.
              <br />
              Workspace ready.
            </h1>
            <p className="mt-4 text-[15px] leading-[1.6] text-zinc-600">
              Continue with your Google account to enter DBOT. Your Google
              Workspace connects automatically so you can start publishing right
              away.
            </p>

            {error && (
              <div className="mt-6 rounded-xl border border-red-500/20 bg-red-50 px-4 py-3 text-[13px] text-red-700">
                {error}
              </div>
            )}

            <div className="mt-8">
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={googleLoading}
                className="group flex w-full items-center justify-between rounded-xl bg-[#111111] px-5 py-3.5 text-[14px] font-medium text-white transition-all hover:bg-zinc-800 active:scale-[0.99] disabled:opacity-60"
              >
                <span className="inline-flex items-center gap-3">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white">
                    <svg
                      className="h-3.5 w-3.5"
                      viewBox="0 0 24 24"
                      aria-hidden="true"
                    >
                      <path
                        fill="#4285F4"
                        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                      />
                    </svg>
                  </span>
                  <span>
                    {googleLoading
                      ? "Connecting Google Workspace..."
                      : "Continue with Google"}
                  </span>
                </span>
                <ArrowRight className="h-4 w-4 text-zinc-400 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-white" />
              </button>
            </div>

            {/* Included highlights */}
            <ul className="mt-8 space-y-2.5 border-t border-zinc-200 pt-6">
              {INCLUDED_ITEMS.map((item) => (
                <li
                  key={item}
                  className="flex items-center gap-2.5 text-[13.5px] text-zinc-600"
                >
                  <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-zinc-100 text-[#111111]">
                    <Check className="h-2.5 w-2.5 stroke-[2.5]" />
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Bottom Legal */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[12.5px] text-zinc-400">
            <p>
              By continuing, you agree to our{" "}
              <Link
                href="/terms"
                className="text-zinc-600 underline decoration-zinc-300 underline-offset-2 transition-colors hover:text-[#111111]"
              >
                Terms
              </Link>{" "}
              and{" "}
              <Link
                href="/privacy"
                className="text-zinc-600 underline decoration-zinc-300 underline-offset-2 transition-colors hover:text-[#111111]"
              >
                Privacy Policy
              </Link>
              .
            </p>
          </div>
        </div>

        {/* Right: Architectural Dark Showcase Panel */}
        <div className="hidden p-5 lg:col-span-6 lg:flex">
          <div className="flex w-full flex-col justify-between overflow-hidden rounded-3xl bg-[#111111] p-10 text-white">
            <div className="flex items-center justify-between text-[11.5px] font-mono uppercase tracking-[0.14em] text-zinc-400">
              <span>DBOT · Studio OS</span>
              <span className="inline-flex items-center gap-2 text-emerald-400">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                Auto-Sync Ready
              </span>
            </div>

            {/* Framed Editorial Preview */}
            <div className="my-8 overflow-hidden rounded-2xl border border-white/10 bg-zinc-900">
              <div className="relative aspect-[16/10] w-full">
                <Image
                  src="/landing/hero-social-posting.jpg"
                  alt="Creator publishing with DBOT"
                  fill
                  priority
                  unoptimized
                  sizes="(max-width: 1360px) 45vw, 600px"
                  className="object-cover"
                />
              </div>
              <div className="flex items-center justify-between gap-4 border-t border-white/10 bg-[#161618] px-5 py-4">
                <div className="min-w-0">
                  <p className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-zinc-400">
                    Telegram Voice Note
                  </p>
                  <p className="mt-0.5 truncate text-[13.5px] font-medium text-white">
                    &ldquo;Post #1 to Instagram and TikTok for golden hour&rdquo;
                  </p>
                </div>
                <span className="shrink-0 rounded-full border border-white/15 bg-white/5 px-3 py-1 font-mono text-[11px] text-zinc-300">
                  6 Channels
                </span>
              </div>
            </div>

            {/* Numbered Index Strip */}
            <div className="grid grid-cols-3 divide-x divide-white/10 border-t border-white/10 pt-6">
              <div className="pr-4">
                <p className="font-mono text-[11px] text-zinc-500">01</p>
                <p className="mt-1 text-[13.5px] font-medium text-white">
                  Drive Gallery
                </p>
                <p className="mt-0.5 text-[12px] text-zinc-400">
                  Indexed by #number
                </p>
              </div>
              <div className="px-4">
                <p className="font-mono text-[11px] text-zinc-500">02</p>
                <p className="mt-1 text-[13.5px] font-medium text-white">
                  Calendar Sync
                </p>
                <p className="mt-0.5 text-[12px] text-zinc-400">
                  Voice reminders
                </p>
              </div>
              <div className="pl-4">
                <p className="font-mono text-[11px] text-zinc-500">03</p>
                <p className="mt-1 text-[13.5px] font-medium text-white">
                  One-Tap Post
                </p>
                <p className="mt-0.5 text-[12px] text-zinc-400">
                  Approve in chat
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
