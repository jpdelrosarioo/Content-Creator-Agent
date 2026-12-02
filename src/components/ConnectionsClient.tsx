"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ALL_PLATFORMS, type SocialPlatform } from "@/types/database";
import type { ConnectedSocialAccount } from "@/lib/social/publisher";
import { invalidateCache, useCachedQuery } from "@/lib/client-cache";
import { ExternalLink, Send, ArrowUpRight, Unlink, Copy, Check } from "lucide-react";

const PLATFORM_LABELS: Record<
  SocialPlatform,
  { name: string; format: string }
> = {
  tiktok: { name: "TikTok", format: "Short-form video" },
  instagram: { name: "Instagram", format: "Reels & Posts" },
  youtube: { name: "YouTube", format: "Shorts & Videos" },
  facebook: { name: "Facebook", format: "Pages & Reels" },
  twitter: { name: "X / Twitter", format: "Posts & Clips" },
  linkedin: { name: "LinkedIn", format: "Professional video" },
};

interface ConnectionsApiResponse {
  authenticated: boolean;
  telegramConnected: boolean;
  telegramUsername: string | null;
  googleConnected: boolean;
  driveFolderId: string;
  connectedSocials: ConnectedSocialAccount[];
}

export function ConnectionsSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      {[0, 1].map((card) => (
        <div
          key={card}
          className="rounded-3xl border border-black/[0.06] bg-white p-7 shadow-[0_2px_16px_-6px_rgba(0,0,0,0.06)]"
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-2.5">
              <div className="flex items-center gap-2.5">
                <div className="h-3 w-28 rounded-full bg-black/[0.07]" />
                <div className="h-5 w-24 rounded-full bg-black/[0.05]" />
              </div>
              <div className="h-5 w-44 rounded-lg bg-black/[0.09]" />
              <div className="h-3.5 w-80 max-w-full rounded-full bg-black/[0.06]" />
            </div>
            <div className="h-10 w-36 shrink-0 rounded-full bg-black/[0.08]" />
          </div>
        </div>
      ))}

      <div className="rounded-3xl border border-black/[0.06] bg-white p-7 shadow-[0_2px_16px_-6px_rgba(0,0,0,0.06)]">
        <div className="flex items-center justify-between gap-2">
          <div className="space-y-2">
            <div className="h-3 w-28 rounded-full bg-black/[0.07]" />
            <div className="h-5 w-40 rounded-lg bg-black/[0.09]" />
          </div>
          <div className="h-6 w-28 rounded-full bg-black/[0.06]" />
        </div>
        <div className="mt-2 h-3.5 w-72 max-w-full rounded-full bg-black/[0.06]" />
        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="flex items-center justify-between rounded-2xl border border-black/[0.05] bg-[#f5f5f7]/70 px-4 py-3.5"
            >
              <div className="space-y-2">
                <div className="h-3.5 w-20 rounded-full bg-black/[0.09]" />
                <div className="h-3 w-24 rounded-full bg-black/[0.06]" />
              </div>
              <div className="h-7 w-16 rounded-full bg-black/[0.07]" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function ConnectionsClient() {
  const searchParams = useSearchParams();
  const bannerConnected = searchParams.get("connected");
  const bannerError = searchParams.get("error");

  const { data, loading, refresh } = useCachedQuery<ConnectionsApiResponse>(
    "connections",
    "/api/connections/status"
  );

  const [telegramLink, setTelegramLink] = useState<string | null>(null);
  const [copiedStartCmd, setCopiedStartCmd] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(() => {
    if (bannerError) {
      return `Connection error: ${bannerError}`;
    }
    if (bannerConnected) {
      const label =
        bannerConnected === "google"
          ? "Google Workspace"
          : PLATFORM_LABELS[bannerConnected as SocialPlatform]?.name ||
            bannerConnected;
      return `${label} connected successfully!`;
    }
    return null;
  });
  const [busy, setBusy] = useState<string | null>(null);

  const telegramConnected = Boolean(data?.telegramConnected);

  // Clear deep-link box automatically as soon as Telegram finishes connecting
  useEffect(() => {
    if (telegramConnected && telegramLink) {
      setTelegramLink(null);
      setStatusMsg("Telegram connected successfully!");
    }
  }, [telegramConnected, telegramLink]);

  // Auto-refresh when returning to this tab (from Telegram or OAuth)
  useEffect(() => {
    const onFocusOrVisible = () => {
      if (document.visibilityState === "visible") {
        void refresh();
      }
    };
    window.addEventListener("focus", onFocusOrVisible);
    document.addEventListener("visibilitychange", onFocusOrVisible);
    return () => {
      window.removeEventListener("focus", onFocusOrVisible);
      document.removeEventListener("visibilitychange", onFocusOrVisible);
    };
  }, [refresh]);

  // Poll every 2.5s while waiting for the user to tap Start in Telegram
  useEffect(() => {
    if (!telegramLink || telegramConnected) return;
    const timer = setInterval(() => {
      void refresh();
    }, 2500);
    return () => clearInterval(timer);
  }, [telegramLink, telegramConnected, refresh]);

  if (loading && !data) {
    return <ConnectionsSkeleton />;
  }

  const status: ConnectionsApiResponse = data ?? {
    authenticated: false,
    telegramConnected: false,
    telegramUsername: null,
    googleConnected: false,
    driveFolderId: "",
    connectedSocials: [],
  };

  const connectedByPlatform = new Map(
    status.connectedSocials.map((acc) => [acc.platform, acc])
  );

  const hasAnyConnection =
    status.telegramConnected ||
    status.googleConnected ||
    status.connectedSocials.length > 0;

  async function handleGenerateTelegramLink() {
    setBusy("telegram");
    setStatusMsg(null);
    try {
      const res = await fetch("/api/telegram/link", { method: "POST" });
      const payload = (await res.json()) as {
        deepLink?: string;
        error?: string;
      };
      if (!res.ok) throw new Error(payload.error || "Failed to generate link");
      setTelegramLink(payload.deepLink || null);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Error");
    } finally {
      setBusy(null);
    }
  }

  async function handleConnectSocial(platform: SocialPlatform) {
    setBusy(platform);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/oauth/social/connect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ platform }),
      });
      const payload = (await res.json()) as {
        connectUrl?: string;
        error?: string;
      };
      if (!res.ok || !payload.connectUrl) {
        throw new Error(payload.error || "Failed to start OAuth");
      }
      window.location.href = payload.connectUrl;
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Error");
      setBusy(null);
    }
  }

  async function handleUnlink(
    provider: "telegram" | "google" | "social" | "all",
    options?: { accountId?: string; label?: string }
  ) {
    const busyKey =
      provider === "social" ? `unlink-${options?.accountId}` : `unlink-${provider}`;

    if (
      provider === "all" &&
      !window.confirm(
        "Unlink Telegram, Google Workspace, and all connected social accounts? You can connect new accounts right after."
      )
    ) {
      return;
    }

    setBusy(busyKey);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/connections/unlink", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider,
          accountId: options?.accountId,
        }),
      });
      const payload = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(payload.error || "Failed to unlink account");

      if (provider === "telegram" || provider === "all") {
        setTelegramLink(null);
      }
      if (provider === "google" || provider === "all") {
        invalidateCache("gallery");
      }

      setStatusMsg(
        provider === "all"
          ? "All accounts unlinked. You can now connect new accounts."
          : `${options?.label || provider} unlinked. You can connect a new account anytime.`
      );
      await refresh();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Unlink failed");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-6">
      {statusMsg && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-black/[0.08] bg-white px-4 py-3 text-[13px] text-[#1d1d1f] shadow-sm">
          <span>{statusMsg}</span>
          <button
            onClick={() => void refresh()}
            className="shrink-0 rounded-full bg-black/[0.06] px-3 py-1 text-[11.5px] font-medium text-[#1d1d1f] hover:bg-black/[0.1]"
          >
            Refresh Status
          </button>
        </div>
      )}

      {/* 01. Telegram */}
      <section className="rounded-3xl border border-black/[0.07] bg-white p-7 shadow-[0_2px_16px_-6px_rgba(0,0,0,0.06)] transition-colors hover:border-black/[0.12]">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#6e6e73]">
                01 &middot; Command Channel
              </p>
              {status.telegramConnected ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-600/20 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  Connected
                  {status.telegramUsername
                    ? ` (@${status.telegramUsername.replace(/^@/, "")})`
                    : ""}
                </span>
              ) : (
                <span className="inline-flex items-center rounded-full border border-black/[0.08] bg-[#f5f5f7] px-2.5 py-0.5 text-[11px] font-medium text-[#6e6e73]">
                  Not Connected
                </span>
              )}
            </div>
            <h2 className="mt-1.5 text-[17px] font-semibold tracking-[-0.02em] text-[#1d1d1f]">
              Telegram AI Agent
            </h2>
            <p className="mt-1 text-[13.5px] text-[#6e6e73]">
              Bind your Telegram chat to send voice notes, text commands, and
              approve posts in one tap.
            </p>
          </div>

          {status.telegramConnected ? (
            <button
              onClick={() =>
                handleUnlink("telegram", { label: "Telegram" })
              }
              disabled={busy !== null}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-[#f5f5f7] px-5 py-2.5 text-[13px] font-medium text-[#1d1d1f] ring-1 ring-black/[0.09] transition-all duration-150 hover:scale-[1.02] hover:bg-red-50 hover:text-red-600 hover:ring-red-200 active:scale-[0.98] disabled:opacity-50"
            >
              <Unlink className="h-3.5 w-3.5" />
              {busy === "unlink-telegram" ? "Unlinking..." : "Unlink"}
            </button>
          ) : (
            <button
              onClick={handleGenerateTelegramLink}
              disabled={busy !== null}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-[#1d1d1f] px-5 py-2.5 text-[13px] font-semibold text-white transition-all duration-150 hover:scale-[1.02] hover:bg-black active:scale-[0.98] disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              {busy === "telegram" ? "Generating..." : "Connect Telegram"}
            </button>
          )}
        </div>

        {telegramLink && !status.telegramConnected && (() => {
          let startCmd = "";
          try {
            const token = new URL(telegramLink).searchParams.get("start");
            if (token) startCmd = `/start ${token}`;
          } catch {
            // Ignore malformed URL
          }
          return (
            <div className="mt-5 space-y-2.5 rounded-2xl border border-black/[0.08] bg-[#f5f5f7] px-4 py-3 text-[13px]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="truncate font-mono text-[#1d1d1f]">
                  {telegramLink}
                </span>
                <div className="flex shrink-0 items-center gap-2">
                  {startCmd && (
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(startCmd);
                        setCopiedStartCmd(true);
                        setTimeout(() => setCopiedStartCmd(false), 2000);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-xs font-medium text-[#1d1d1f] ring-1 ring-black/[0.1] transition hover:bg-black/[0.04]"
                    >
                      {copiedStartCmd ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                          Copied!
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          Copy /start
                        </>
                      )}
                    </button>
                  )}
                  <a
                    href={telegramLink}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#1d1d1f] px-3.5 py-1.5 text-xs font-medium text-white transition hover:bg-black"
                  >
                    Open Telegram <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              </div>
              {startCmd && (
                <p className="text-[11.5px] text-[#6e6e73]">
                  If Telegram opens an existing chat without connecting, click{" "}
                  <strong>Copy /start</strong> and paste{" "}
                  <code className="rounded bg-black/[0.06] px-1.5 py-0.5 font-mono text-[11px] text-[#1d1d1f]">
                    {startCmd}
                  </code>{" "}
                  directly into the bot chat.
                </p>
              )}
            </div>
          );
        })()}
      </section>

      {/* 02. Google Workspace */}
      <section className="rounded-3xl border border-black/[0.07] bg-white p-7 shadow-[0_2px_16px_-6px_rgba(0,0,0,0.06)] transition-colors hover:border-black/[0.12]">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#6e6e73]">
                02 &middot; Live Gallery &amp; Calendar
              </p>
              {status.googleConnected ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-600/20 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  Auto-Sync Active
                </span>
              ) : (
                <span className="inline-flex items-center rounded-full border border-black/[0.08] bg-[#f5f5f7] px-2.5 py-0.5 text-[11px] font-medium text-[#6e6e73]">
                  Not Connected
                </span>
              )}
            </div>
            <h2 className="mt-1.5 text-[17px] font-semibold tracking-[-0.02em] text-[#1d1d1f]">
              Google Workspace
            </h2>
            <p className="mt-1 text-[13.5px] text-[#6e6e73]">
              Automatically crawls your Google Drive photos &amp; videos in the
              background and syncs Google Calendar.
            </p>
          </div>

          {status.googleConnected ? (
            <button
              onClick={() =>
                handleUnlink("google", { label: "Google Workspace" })
              }
              disabled={busy !== null}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-[#f5f5f7] px-5 py-2.5 text-[13px] font-medium text-[#1d1d1f] ring-1 ring-black/[0.09] transition-all duration-150 hover:scale-[1.02] hover:bg-red-50 hover:text-red-600 hover:ring-red-200 active:scale-[0.98] disabled:opacity-50"
            >
              <Unlink className="h-3.5 w-3.5" />
              {busy === "unlink-google" ? "Unlinking..." : "Unlink"}
            </button>
          ) : (
            <a
              href="/api/oauth/google"
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full bg-[#1d1d1f] px-5 py-2.5 text-[13px] font-semibold text-white transition-all duration-150 hover:scale-[1.02] hover:bg-black active:scale-[0.98]"
            >
              Connect Google
              <ArrowUpRight className="h-3.5 w-3.5" />
            </a>
          )}
        </div>
      </section>

      {/* 03. Social Media Accounts */}
      <section className="rounded-3xl border border-black/[0.07] bg-white p-7 shadow-[0_2px_16px_-6px_rgba(0,0,0,0.06)] transition-colors hover:border-black/[0.12]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#6e6e73]">
              03 &middot; Social Channels
            </p>
            <h2 className="mt-1.5 text-[17px] font-semibold tracking-[-0.02em] text-[#1d1d1f]">
              Connected Platforms
            </h2>
          </div>
          <span className="rounded-full border border-black/[0.08] bg-[#f5f5f7] px-3 py-1 text-[11.5px] font-medium tabular-nums text-[#515154]">
            {connectedByPlatform.size} / {ALL_PLATFORMS.length} Connected
          </span>
        </div>
        <p className="mt-1 text-[13.5px] text-[#6e6e73]">
          Link your accounts once — then tell your Telegram agent where to
          publish.
        </p>

        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {ALL_PLATFORMS.map((platform) => {
            const info = PLATFORM_LABELS[platform];
            const acc = connectedByPlatform.get(platform);
            const isConnected = Boolean(acc);
            const unlinkKey = `unlink-${acc?.id}`;
            return (
              <div
                key={platform}
                className={`flex items-center justify-between rounded-2xl border px-4 py-3.5 transition-all duration-200 ${
                  isConnected
                    ? "border-emerald-600/20 bg-emerald-50/60"
                    : "border-black/[0.07] bg-[#f5f5f7]/70 hover:border-black/[0.14] hover:bg-[#f5f5f7]"
                }`}
              >
                <div className="min-w-0 pr-2">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-[13.5px] font-medium text-[#1d1d1f]">
                      {info.name}
                    </p>
                    {isConnected && (
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
                    )}
                  </div>
                  <p className="truncate text-[11.5px] text-[#6e6e73]">
                    {isConnected
                      ? acc?.username
                        ? `@${acc.username.replace(/^@/, "")}`
                        : acc?.displayName || "Connected"
                      : info.format}
                  </p>
                </div>

                {isConnected && acc ? (
                  <button
                    onClick={() =>
                      handleUnlink("social", {
                        accountId: acc.id,
                        label: info.name,
                      })
                    }
                    disabled={busy !== null}
                    className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white px-3.5 py-1.5 text-[12px] font-medium text-[#1d1d1f] ring-1 ring-black/[0.09] transition-all duration-150 hover:scale-[1.03] hover:bg-red-50 hover:text-red-600 hover:ring-red-200 active:scale-[0.97] disabled:opacity-50"
                  >
                    {busy === unlinkKey ? "..." : "Unlink"}
                  </button>
                ) : (
                  <button
                    onClick={() => handleConnectSocial(platform)}
                    disabled={busy !== null}
                    className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white px-3.5 py-1.5 text-[12px] font-medium text-[#1d1d1f] ring-1 ring-black/[0.09] transition-all duration-150 hover:scale-[1.03] hover:bg-[#1d1d1f] hover:text-white active:scale-[0.97] disabled:opacity-50"
                  >
                    {busy === platform ? "..." : "Connect"}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {hasAnyConnection && (
        <div className="flex justify-end pt-1">
          <button
            onClick={() => handleUnlink("all")}
            disabled={busy !== null}
            className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[12px] font-medium text-[#6e6e73] transition-colors hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
          >
            <Unlink className="h-3.5 w-3.5" />
            {busy === "unlink-all"
              ? "Unlinking all..."
              : "Unlink all connected accounts"}
          </button>
        </div>
      )}
    </div>
  );
}
