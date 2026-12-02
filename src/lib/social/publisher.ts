import type { PlatformPayloadMap, SocialPlatform } from "@/types/database";

export interface ConnectedSocialAccount {
  id: string;
  platform: SocialPlatform;
  username?: string;
  displayName?: string;
}

export interface PublishRequest {
  userId: string;
  profileId: string;
  mediaUrl: string;
  mediaType: "video" | "image";
  platforms: SocialPlatform[];
  payloads: PlatformPayloadMap;
  scheduledFor?: string | null;
}

export interface PublishResult {
  results: Record<string, { ok: boolean; url?: string; error?: string }>;
}

export interface SocialPublisher {
  createConnectUrl(params: {
    userId: string;
    profileId: string;
    platform: SocialPlatform;
    redirectUrl: string;
  }): Promise<string>;

  listConnectedAccounts(profileId: string): Promise<ConnectedSocialAccount[]>;

  disconnectAccount(accountId: string): Promise<void>;

  publish(request: PublishRequest): Promise<PublishResult>;
}
