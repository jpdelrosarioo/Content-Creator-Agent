"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Images,
  Link2,
  SlidersHorizontal,
  LogIn,
  LogOut,
} from "lucide-react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { clearAllCache, prefetchQuery } from "@/lib/client-cache";

const NAV_ITEMS = [
  {
    href: "/connections",
    label: "Connections",
    icon: Link2,
    cacheKey: "connections",
    apiUrl: "/api/connections/status",
  },
  {
    href: "/gallery",
    label: "Live Gallery",
    icon: Images,
    cacheKey: "gallery",
    apiUrl: "/api/gallery",
  },
  {
    href: "/brand-voice",
    label: "Agent Settings",
    icon: SlidersHorizontal,
    cacheKey: "brand-voice",
    apiUrl: "/api/brand-voice",
  },
];

export function NavShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [pendingPath, setPendingPath] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    setPendingPath(null);
    setSigningOut(false);
  }, [pathname]);

  useEffect(() => {
    const supabase = createBrowserSupabaseClient();
    supabase.auth.getUser().then(({ data }) => {
      setUserEmail(data.user?.email ?? null);
    });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT") {
        clearAllCache();
      }
      setUserEmail(session?.user?.email ?? null);
    });
    return () => subscription.unsubscribe();
  }, []);

  if (
    pathname === "/" ||
    pathname === "/login" ||
    pathname === "/privacy" ||
    pathname === "/terms"
  ) {
    return <>{children}</>;
  }

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    setPendingPath("/login");
    clearAllCache();
    const supabase = createBrowserSupabaseClient();
    await supabase.auth.signOut({ scope: "local" });
    router.replace("/login");
    router.refresh();
  }

  const currentPath = pendingPath ?? pathname;
  const activeIndex = NAV_ITEMS.findIndex((item) => item.href === currentPath);

  return (
    <div className="min-h-screen bg-white text-[#1d1d1f]">
      <div className="mx-auto flex min-h-screen w-full max-w-[1360px] md:px-8 lg:px-10">
        <aside className="sticky top-0 hidden h-screen w-56 shrink-0 border-r border-black/[0.06] bg-white py-8 pr-5 md:flex md:flex-col">
        <div className="mb-8 px-4 pt-1">
          <div className="flex items-center gap-2.5">
            <div className="flex h-[30px] w-[30px] shrink-0 items-center justify-center transition-transform duration-300 hover:scale-105">
              <Image
                src="/logo.png"
                alt="DBOT logo"
                width={30}
                height={30}
                className="h-full w-full object-contain"
                priority
              />
            </div>
            <p className="font-brand text-[25px] font-bold uppercase leading-none tracking-[0.06em] text-[#1d1d1f]">
              DBOT
            </p>
          </div>
          <p className="mt-1 text-[11px] font-medium tracking-[0.01em] text-[#86868b]">
            Live Telegram Agent
          </p>
        </div>

        <nav className="relative flex flex-1 flex-col gap-2">
          {activeIndex >= 0 && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-0 right-0 h-11 rounded-xl bg-black/[0.06] ring-1 ring-black/[0.07] shadow-[0_2px_10px_-2px_rgba(0,0,0,0.06)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
              style={{
                transform: `translateY(${activeIndex * 52}px)`,
              }}
            />
          )}

          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = currentPath === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch
                onMouseEnter={() => prefetchQuery(item.cacheKey, item.apiUrl)}
                onClick={() => {
                  if (item.href !== pathname) {
                    setPendingPath(item.href);
                  }
                }}
                className={`group relative z-10 flex h-11 items-center gap-3.5 whitespace-nowrap rounded-xl px-4 text-[14.5px] font-medium tracking-[-0.01em] transition-colors duration-200 ease-out active:scale-[0.98] ${
                  active
                    ? "text-[#1d1d1f]"
                    : "text-[#6e6e73] hover:bg-black/[0.035] hover:text-[#1d1d1f]"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`absolute left-0 h-5 w-[3px] rounded-r-full bg-[#1d1d1f] transition-all duration-300 ease-out ${
                    active ? "scale-y-100 opacity-100" : "scale-y-0 opacity-0"
                  }`}
                />
                <Icon
                  className={`h-[18px] w-[18px] transition-transform duration-200 ease-out ${
                    active
                      ? "scale-110 text-[#1d1d1f]"
                      : "group-hover:scale-110 group-hover:text-[#1d1d1f]"
                  }`}
                />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="mt-4 space-y-3">
          <div className="flex items-center gap-2.5 rounded-2xl border border-black/[0.07] bg-[#f5f5f7] px-3.5 py-2.5 text-[11.5px] text-[#515154]">
            <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]" />
            <span>Controlled via Telegram</span>
          </div>

          {userEmail || signingOut ? (
            <div className="rounded-2xl border border-black/[0.07] bg-[#f5f5f7] p-3.5 text-xs">
              <p className="truncate font-medium text-[#1d1d1f]">
                {userEmail ?? "Signing out..."}
              </p>
              <button
                onClick={handleSignOut}
                disabled={signingOut}
                className="mt-2.5 inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-[12px] font-medium text-[#1d1d1f] ring-1 ring-black/[0.08] transition-all duration-150 hover:scale-[1.02] hover:bg-neutral-100 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-60"
              >
                <LogOut className="h-3.5 w-3.5" />
                {signingOut ? "Signing out..." : "Sign Out"}
              </button>
            </div>
          ) : (
            <Link
              href="/login"
              className="flex w-full items-center justify-center gap-2 rounded-full bg-[#1d1d1f] px-4 py-2 text-xs font-semibold text-white transition-all duration-150 hover:scale-[1.02] hover:bg-black active:scale-[0.98]"
            >
              <LogIn className="h-3.5 w-3.5" />
              Sign In
            </Link>
          )}
        </div>
      </aside>

        <main className="relative min-w-0 flex-1">
          {pendingPath && (
            <div className="pointer-events-none fixed left-0 right-0 top-0 z-50 h-[2px] overflow-hidden bg-black/10">
              <div className="h-full w-1/3 animate-pulse bg-[#1d1d1f]" />
            </div>
          )}
          <div
            key={pathname}
            className="page-enter w-full max-w-[1180px] pb-20 pl-[clamp(16px,4vw,48px)] pr-4 pt-8"
          >
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
