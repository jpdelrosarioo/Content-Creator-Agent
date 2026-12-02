import type { SocialPlatform } from "@/types/database";
import type {
  ConnectedSocialAccount,
  PublishRequest,
  PublishResult,
  SocialPublisher,
} from "./publisher";
import { isDirectXConfigured, publishDirectToX } from "./x-direct-adapter";
import { prepareInstagramImageIfNeeded } from "./image-prep";

function normalizePlatform(raw: string): SocialPlatform {
  const lower = raw.toLowerCase();
  if (lower === "x") return "twitter";
  return lower as SocialPlatform;
}

/**
 * Late (https://getlate.dev) Unified Social API Adapter.
 * Supports TikTok, Instagram, YouTube, Facebook, X/Twitter, and LinkedIn
 * behind the provider-agnostic SocialPublisher interface.
 */
export class LateSocialPublisher implements SocialPublisher {
  private readonly baseUrl: string;
  private readonly apiKey: string;

  constructor() {
    this.baseUrl =
      process.env.LATE_API_BASE_URL || "https://getlate.dev/api/v1";
    this.apiKey = process.env.LATE_API_KEY || "";
  }

  private get headers(): HeadersInit {
    if (!this.apiKey) {
      throw new Error("LATE_API_KEY is not configured.");
    }
    return {
      Authorization: `Bearer ${this.apiKey}`,
      "Content-Type": "application/json",
    };
  }

  async ensureProfile(userId: string, name?: string): Promise<string> {
    const res = await fetch(`${this.baseUrl}/profiles`, {
      method: "POST",
      headers: this.headers,
      body: JSON.stringify({
        name: name || `creator-${userId.slice(0, 8)}`,
        description: `Creator AI Agent profile for user ${userId}`,
      }),
    });

    if (res.ok) {
      const data = (await res.json()) as {
        profile?: { _id?: string; id?: string };
        _id?: string;
        id?: string;
      };
      const id = data.profile?._id || data.profile?.id || data._id || data.id;
      if (id) return id;
    }

    // Fallback: only reuse an existing profile that explicitly belongs to this userId.
    // Never fall back to profiles[0] indiscriminately, which would cause cross-tenant
    // social account takeover in multi-user deployments.
    const expectedDesc = `Creator AI Agent profile for user ${userId}`;
    const listRes = await fetch(`${this.baseUrl}/profiles`, {
      method: "GET",
      headers: this.headers,
    });
    if (listRes.ok) {
      const listData = (await listRes.json()) as {
        profiles?: Array<{ _id?: string; id?: string; description?: string }>;
      };
      const ownedProfile = (listData.profiles || []).find(
        (p) => p.description === expectedDesc
      );
      const existingId = ownedProfile?._id || ownedProfile?.id;
      if (existingId) return existingId;
    }

    const text = await res.text().catch(() => "");
    throw new Error(`Late ensureProfile failed (${res.status}): ${text}`);
  }

  async createConnectUrl(params: {
    userId: string;
    profileId: string;
    platform: SocialPlatform;
    redirectUrl: string;
  }): Promise<string> {
    const query = new URLSearchParams({
      profileId: params.profileId,
      redirect_url: params.redirectUrl,
    });
    const res = await fetch(
      `${this.baseUrl}/connect/${params.platform}?${query.toString()}`,
      {
        method: "GET",
        headers: this.headers,
      }
    );
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Late createConnectUrl failed (${res.status}): ${text}`);
    }
    const data = (await res.json()) as { authUrl?: string; url?: string };
    const url = data.authUrl || data.url;
    if (!url) throw new Error("Late API did not return an OAuth connect URL.");
    return url;
  }

  async listConnectedAccounts(
    profileId: string
  ): Promise<ConnectedSocialAccount[]> {
    const res = await fetch(
      `${this.baseUrl}/accounts?profileId=${encodeURIComponent(profileId)}`,
      {
        method: "GET",
        headers: this.headers,
      }
    );
    if (!res.ok) {
      const text = await res.text();
      throw new Error(
        `Late listConnectedAccounts failed (${res.status}): ${text}`
      );
    }
    const raw = (await res.json()) as
      | {
          accounts?: Array<{
            _id?: string;
            id?: string;
            platform: string;
            username?: string;
            displayName?: string;
          }>;
        }
      | Array<{
          _id?: string;
          id?: string;
          platform: string;
          username?: string;
          displayName?: string;
        }>;

    const list = Array.isArray(raw) ? raw : raw.accounts || [];
    const mapped: ConnectedSocialAccount[] = list.map((acc) => ({
      id: acc._id || acc.id || "",
      platform: normalizePlatform(acc.platform),
      username: acc.username,
      displayName: acc.displayName,
    }));

    if (isDirectXConfigured() && !mapped.some((a) => a.platform === "twitter")) {
      mapped.push({
        id: "x-direct",
        platform: "twitter",
        username: process.env.X_USERNAME || "x-direct",
        displayName: "X (Direct API)",
      });
    }

    return mapped;
  }

  async disconnectAccount(accountId: string): Promise<void> {
    const res = await fetch(
      `${this.baseUrl}/accounts/${encodeURIComponent(accountId)}`,
      {
        method: "DELETE",
        headers: this.headers,
      }
    );
    if (!res.ok && res.status !== 404) {
      const text = await res.text();
      throw new Error(
        `Late disconnectAccount failed (${res.status}): ${text}`
      );
    }
  }

  async publish(request: PublishRequest): Promise<PublishResult> {
    const needsLate = request.platforms.some(
      (p) => !(p === "twitter" && isDirectXConfigured() && !request.scheduledFor)
    );
    const accounts =
      needsLate && request.profileId
        ? await this.listConnectedAccounts(request.profileId)
        : [];
    const results: PublishResult["results"] = {};

    // Publish per-platform so each platform gets its exact customized caption/title/hashtags
    for (const platform of request.platforms) {
      const payload = request.payloads[platform];
      const hashtagsText = payload?.hashtags?.length
        ? `\n\n${payload.hashtags.map((h) => (h.startsWith("#") ? h : `#${h}`)).join(" ")}`
        : "";
      const content = `${payload?.caption || ""}${hashtagsText}`.trim();

      // Use direct X API v2 (free developer tier) when configured, bypassing Zernio/Late billing
      if (platform === "twitter" && isDirectXConfigured() && !request.scheduledFor) {
        results[platform] = await publishDirectToX({
          text: content,
          mediaUrl: request.mediaUrl,
          mediaType: request.mediaType,
          userId: request.userId,
        });
        continue;
      }

      const account = accounts.find((a) => a.platform === platform);
      if (!account) {
        results[platform] = {
          ok: false,
          error: `No connected ${platform} account found. Connect it in /connections.`,
        };
        continue;
      }

      const effectiveMediaUrl =
        platform === "instagram" && request.mediaType === "image"
          ? await prepareInstagramImageIfNeeded(request.userId, request.mediaUrl)
          : request.mediaUrl;

      const body: Record<string, unknown> = {
        content,
        mediaItems: [
          {
            type: request.mediaType,
            url: effectiveMediaUrl,
          },
        ],
        platforms: [
          {
            platform,
            accountId: account.id,
            ...(platform === "youtube" && payload?.title
              ? { platformSpecificData: { title: payload.title } }
              : {}),
          },
        ],
      };

      if (request.scheduledFor) {
        body.scheduledFor = request.scheduledFor;
      } else {
        body.publishNow = true;
      }

      try {
        const res = await fetch(`${this.baseUrl}/posts`, {
          method: "POST",
          headers: this.headers,
          body: JSON.stringify(body),
        });
        const text = await res.text();
        if (!res.ok) {
          results[platform] = {
            ok: false,
            error: `Late publish error (${res.status}): ${text}`,
          };
          continue;
        }
        const json = JSON.parse(text) as {
          post?: { platforms?: Array<{ platformPostUrl?: string }> };
        };
        const url = json.post?.platforms?.[0]?.platformPostUrl;
        results[platform] = { ok: true, url };
      } catch (err) {
        results[platform] = {
          ok: false,
          error: err instanceof Error ? err.message : "Unknown publish error",
        };
      }
    }

    return { results };
  }
}

export function getSocialPublisher(): LateSocialPublisher {
  return new LateSocialPublisher();
}
