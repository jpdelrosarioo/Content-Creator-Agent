import { Bot, InlineKeyboard, InputFile } from "grammy";
import { createAdminClient } from "@/lib/supabase/admin";
import { runCreatorAgentTurn } from "@/lib/agent/orchestrator";
import {
  publishPostDraftById,
  type OutgoingMediaAttachment,
} from "@/lib/agent/tools";
import { markdownToTelegramHtml } from "@/lib/telegram/format";
import {
  createTelegramAlbumBatcher,
  formatTelegramUploadSummary,
} from "@/lib/telegram/album-batcher";
import { ensureMediaAnalyzed } from "@/lib/agent/media-analyzer";
import type { MediaItem } from "@/types/database";
import {
  hasDisallowedActiveContentSignature,
  MAX_UPLOAD_BYTES,
  validateMediaMimeType,
} from "@/lib/security";

let botInstance: Bot | null = null;

async function downloadTelegramFile(
  bot: Bot,
  fileId: string
): Promise<{ buffer: Buffer; filePath: string }> {
  const file = await bot.api.getFile(fileId);
  if (!file.file_path) {
    throw new Error("Telegram did not return a file_path.");
  }
  const token = process.env.TELEGRAM_BOT_TOKEN!;
  const url = `https://api.telegram.org/file/bot${token}/${file.file_path}`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to download Telegram file (${res.status}).`);
  }
  return {
    buffer: Buffer.from(await res.arrayBuffer()),
    filePath: file.file_path,
  };
}

async function withTypingIndicator<T>(
  ctx: { replyWithChatAction: (action: "typing" | "upload_video") => Promise<unknown> },
  action: "typing" | "upload_video",
  fn: () => Promise<T>
): Promise<T> {
  await ctx.replyWithChatAction(action).catch(() => {});
  const interval = setInterval(() => {
    void ctx.replyWithChatAction(action).catch(() => {});
  }, 4000);
  try {
    return await fn();
  } finally {
    clearInterval(interval);
  }
}

async function resolveLinkedUserId(chatId: number): Promise<string | null> {
  const supabase = createAdminClient();
  const { data } = await supabase
    .from("telegram_links")
    .select("user_id")
    .eq("telegram_chat_id", chatId)
    .single();
  return data?.user_id || null;
}

export function getTelegramBot(): Bot {
  if (botInstance) return botInstance;

  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    throw new Error("TELEGRAM_BOT_TOKEN is not configured.");
  }

  const bot = new Bot(token);

  // /start <one_time_token> — 1-click Web Dashboard -> Telegram linking
  bot.command("start", async (ctx) => {
    const startToken = ctx.match?.trim();
    const chatId = ctx.chat.id;
    const username = ctx.from?.username || null;

    if (!startToken) {
      const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
      await ctx.reply(
        `Welcome to CreatorPilot!\n\nTo connect your account, open ${appUrl}/connections and click "Connect Telegram".`
      );
      return;
    }

    const supabase = createAdminClient();
    const nowIso = new Date().toISOString();

    // Atomically consume the one-time link token to prevent concurrent replay
    const { data: linkRow, error } = await supabase
      .from("telegram_link_tokens")
      .update({ used_at: nowIso })
      .eq("token", startToken)
      .is("used_at", null)
      .gt("expires_at", nowIso)
      .select("*")
      .maybeSingle();

    if (error || !linkRow) {
      await ctx.reply(
        "That link token is invalid or expired. Please generate a fresh link from your Web Dashboard (/connections)."
      );
      return;
    }

    // Clear any prior binding on this chatId so re-linking to a different account never hits a UNIQUE constraint error
    await supabase
      .from("telegram_links")
      .delete()
      .eq("telegram_chat_id", chatId);

    const { error: upsertErr } = await supabase.from("telegram_links").upsert(
      {
        user_id: linkRow.user_id,
        telegram_chat_id: chatId,
        telegram_username: username,
        linked_at: nowIso,
      },
      { onConflict: "user_id" }
    );
    if (upsertErr) {
      await ctx.reply(`Failed to link Telegram account: ${upsertErr.message}`);
      return;
    }

    await ctx.reply(
      "Connected! You can now:\n• Forward videos here to add them to your numbered gallery\n• Send a voice note like \"Post video #1 to TikTok and Instagram\"\n• Ask me to schedule shoots or set reminders!"
    );
  });

  // /reset — Clear conversational memory
  bot.command("reset", async (ctx) => {
    const userId = await resolveLinkedUserId(ctx.chat.id);
    if (!userId) {
      await ctx.reply("Please link your account first from the Web Dashboard.");
      return;
    }
    const supabase = createAdminClient();
    await supabase
      .from("profiles")
      .update({ last_interaction_id: null })
      .eq("id", userId);
    await ctx.reply("Conversation memory cleared. Fresh start!");
  });

  // /gallery — Quick 1-tap Phone Gallery picker link right inside Telegram
  bot.command("gallery", async (ctx) => {
    const appUrl = (
      process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"
    ).replace(/\/+$/, "");
    const isPublicHttps =
      appUrl.startsWith("https://") && !appUrl.includes("localhost");
    const keyboard = isPublicHttps
      ? new InlineKeyboard().url(
          "Open Phone Gallery Picker",
          `${appUrl}/gallery`
        )
      : undefined;

    const text = isPublicHttps
      ? "Add photos or videos from your phone in 2 ways:\n\n• <b>Telegram Uploads (right here):</b> Tap the paperclip icon and send any photo, video, album, or uncompressed file.\n• <b>Phone Gallery (batch picker):</b> Tap the button below to upload multiple photos/videos with their original capture dates preserved."
      : `Add photos or videos from your phone in 2 ways:\n\n• <b>Telegram Uploads (right here):</b> Tap the paperclip icon and send any photo, video, album, or uncompressed file.\n• <b>Phone Gallery (batch picker):</b> Open <code>${appUrl}/gallery</code> in your browser and tap <b>Phone Gallery</b>.`;

    await ctx.reply(text, {
      parse_mode: "HTML",
      ...(keyboard ? { reply_markup: keyboard } : {}),
    });
  });

  const albumBatcher = createTelegramAlbumBatcher({
    debounceMs: 1200,
    onFlush: async (items) => {
      if (items.length === 0) return;
      const { chatId, userId } = items[0];
      const caption = items.find((i) => i.caption)?.caption;
      const replyAdapter = {
        reply: (text: string, other?: Record<string, unknown>) =>
          bot.api.sendMessage(chatId, text, other as never),
        replyWithPhoto: (
          photo: string | InputFile,
          other?: Record<string, unknown>
        ) => bot.api.sendPhoto(chatId, photo, other as never),
        replyWithVideo: (
          video: string | InputFile,
          other?: Record<string, unknown>
        ) => bot.api.sendVideo(chatId, video, other as never),
      };

      try {
        if (caption) {
          const savedDesc =
            items.length === 1
              ? `${items[0].kind} #${items[0].galleryNumber}`
              : `${items.length} Telegram Uploads (${items.map((i) => `#${i.galleryNumber}`).join(", ")})`;
          const turn = await runCreatorAgentTurn({
            userId,
            text: `[Just saved as ${savedDesc}] ${caption}`,
          });
          await sendAgentReplyWithActions(replyAdapter, turn);
        } else {
          await bot.api.sendMessage(
            chatId,
            formatTelegramUploadSummary(items),
            { parse_mode: "HTML" }
          );
        }
      } catch (err) {
        await bot.api
          .sendMessage(
            chatId,
            `Saved media, but follow-up failed: ${err instanceof Error ? err.message : "Unknown error"}`
          )
          .catch(() => {});
      }
    },
  });

  // Incoming Video, Photo, or Uncompressed Media File -> Save into Media Vault as Telegram Upload (#N)
  bot.on(["message:video", "message:photo", "message:document"], async (ctx) => {
    const userId = await resolveLinkedUserId(ctx.chat.id);
    if (!userId) {
      await ctx.reply("Please connect your Telegram account in the Web Dashboard first.");
      return;
    }

    const video = ctx.message.video;
    const photos = ctx.message.photo;
    const doc = ctx.message.document;

    // Ignore non-media documents (PDFs, zips, etc.)
    if (doc && !doc.mime_type?.startsWith("image/") && !doc.mime_type?.startsWith("video/")) {
      return;
    }

    await ctx.replyWithChatAction("upload_video");

    try {
      const fileId = video
        ? video.file_id
        : doc
          ? doc.file_id
          : photos?.[photos.length - 1]?.file_id;

      if (!fileId) return;

      const rawMimeType = video?.mime_type || doc?.mime_type || "image/jpeg";
      const mimeCheck = validateMediaMimeType(rawMimeType);
      if (!mimeCheck.valid) {
        await ctx.reply("Unsupported media format. Please send an MP4/MOV video or JPEG/PNG/WebP/HEIC photo.");
        return;
      }

      const mimeType = mimeCheck.normalizedMime;
      const ext = mimeCheck.ext;
      const fileName = (
        video?.file_name ||
        doc?.file_name ||
        `telegram-${Date.now()}.${ext}`
      )
        .replace(/[^\w.\-() ]+/g, "_")
        .slice(0, 180);

      const { buffer } = await downloadTelegramFile(bot, fileId);
      if (
        buffer.length === 0 ||
        buffer.length > MAX_UPLOAD_BYTES ||
        hasDisallowedActiveContentSignature(buffer)
      ) {
        await ctx.reply("Could not save media: file is too large or contains disallowed content.");
        return;
      }
      const supabase = createAdminClient();

      const { data: nextNum, error: numErr } = await supabase.rpc(
        "next_gallery_number",
        { p_user_id: userId }
      );
      if (numErr) throw numErr;

      const galleryNumber = nextNum as number;
      const storagePath = `${userId}/vault-${galleryNumber}.${ext}`;

      const { error: uploadErr } = await supabase.storage
        .from("media-vault")
        .upload(storagePath, buffer, {
          contentType: mimeType,
          upsert: true,
        });
      if (uploadErr) throw uploadErr;

      const { data: urlData } = supabase.storage
        .from("media-vault")
        .getPublicUrl(storagePath);

      const { data: insertedItem, error: insertErr } = await supabase
        .from("media_items")
        .insert({
          user_id: userId,
          gallery_number: galleryNumber,
          source: "telegram_upload",
          external_file_id: fileId,
          storage_path: storagePath,
          public_url: urlData.publicUrl,
          file_name: fileName,
          mime_type: mimeType,
          file_size_bytes: buffer.length,
          duration_sec: video?.duration || null,
        })
        .select("*")
        .single();

      if (insertErr) throw insertErr;

      // Auto-analyze & tag in background so the agent immediately knows what's inside
      if (insertedItem) {
        void ensureMediaAnalyzed(userId, insertedItem as MediaItem).catch(
          () => {}
        );
      }

      const kind = mimeType.startsWith("video/") ? "Video" : "Photo";
      const caption = ctx.message.caption?.trim() || undefined;

      await albumBatcher.add({
        chatId: ctx.chat.id,
        userId,
        mediaGroupId: ctx.message.media_group_id,
        galleryNumber,
        kind,
        fileName,
        source: "telegram_upload",
        caption,
      });
    } catch (err) {
      await ctx.reply(
        `Could not save media: ${err instanceof Error ? err.message : "Unknown error"}`
      );
    }
  });

  // Incoming Voice Note or Text -> Run Gemini Multimodal Agent
  bot.on(["message:voice", "message:text"], async (ctx) => {
    const userId = await resolveLinkedUserId(ctx.chat.id);
    if (!userId) {
      const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
      await ctx.reply(
        `Your Telegram isn't linked yet. Connect it here: ${appUrl}/connections`
      );
      return;
    }

    try {
      const turn = await withTypingIndicator(ctx, "typing", async () => {
        let audioBuffer: Buffer | undefined;
        let audioMimeType: string | undefined;

        if (ctx.message.voice) {
          const downloaded = await downloadTelegramFile(
            bot,
            ctx.message.voice.file_id
          );
          audioBuffer = downloaded.buffer;
          audioMimeType = ctx.message.voice.mime_type || "audio/ogg";
        }

        return runCreatorAgentTurn({
          userId,
          text: ctx.message.text,
          audioBuffer,
          audioMimeType,
        });
      });

      await sendAgentReplyWithActions(ctx, turn);
    } catch (err) {
      await ctx.reply(
        `Agent error: ${err instanceof Error ? err.message : "Something went wrong."}`
      );
    }
  });

  // Inline Approval Button Callbacks
  bot.on("callback_query:data", async (ctx) => {
    const data = ctx.callbackQuery.data;
    const chatId = ctx.chat?.id;
    if (!chatId) return;

    const userId = await resolveLinkedUserId(chatId);
    if (!userId) {
      await ctx.answerCallbackQuery({ text: "Account not linked." });
      return;
    }

    if (data.startsWith("approve:")) {
      const draftId = data.slice("approve:".length);
      await ctx.answerCallbackQuery({ text: "Publishing your post..." });
      try {
        const { ok, results } = await publishPostDraftById(userId, draftId);
        const lines = Object.entries(results).map(([platform, r]) =>
          r.ok
            ? `• ${platform}: Published${r.url ? ` — ${r.url}` : ""}`
            : `• ${platform}: Failed (${r.error})`
        );
        await ctx.reply(
          `${ok ? "Post published!" : "Publishing had errors:"}\n${lines.join("\n")}`
        );
      } catch (err) {
        await ctx.reply(
          `Failed to publish: ${err instanceof Error ? err.message : "Unknown error"}`
        );
      }
      return;
    }

    if (data.startsWith("cancel:")) {
      const draftId = data.slice("cancel:".length);
      const supabase = createAdminClient();
      await supabase
        .from("post_drafts")
        .update({ status: "cancelled", updated_at: new Date().toISOString() })
        .eq("id", draftId)
        .eq("user_id", userId);
      await ctx.answerCallbackQuery({ text: "Draft cancelled." });
      await ctx.reply("Draft cancelled.");
    }
  });

  botInstance = bot;
  return bot;
}

async function sendAgentReplyWithActions(
  ctx: {
    reply: (text: string, other?: Record<string, unknown>) => Promise<unknown>;
    replyWithPhoto: (
      photo: string | InputFile,
      other?: Record<string, unknown>
    ) => Promise<unknown>;
    replyWithVideo: (
      video: string | InputFile,
      other?: Record<string, unknown>
    ) => Promise<unknown>;
  },
  turn: {
    replyText: string;
    pendingDrafts: Array<{ id: string }>;
    mediaToSend?: OutgoingMediaAttachment[];
  }
) {
  const mediaList = turn.mediaToSend || [];
  const htmlText = markdownToTelegramHtml(turn.replyText);

  // If sending a single photo/video with no approval buttons and the reply fits in a Telegram caption,
  // attach the reply directly as the media caption so the user gets ONE clean bubble (no duplicate text).
  const combineSingleMediaCaption =
    mediaList.length === 1 &&
    turn.pendingDrafts.length === 0 &&
    htmlText.length <= 1000;

  let combinedDelivered = false;

  for (const media of mediaList) {
    const captionHtml = combineSingleMediaCaption
      ? htmlText
      : media.caption
        ? markdownToTelegramHtml(media.caption).slice(0, 1000)
        : undefined;
    const captionPlain = combineSingleMediaCaption
      ? turn.replyText.slice(0, 1000)
      : media.caption?.slice(0, 1000);
    const isVideo = media.mimeType.startsWith("video/");

    const sendWith = async (target: string | InputFile) => {
      try {
        if (isVideo) {
          await ctx.replyWithVideo(
            target,
            captionHtml ? { caption: captionHtml, parse_mode: "HTML" } : undefined
          );
        } else {
          await ctx.replyWithPhoto(
            target,
            captionHtml ? { caption: captionHtml, parse_mode: "HTML" } : undefined
          );
        }
        return true;
      } catch {
        if (isVideo) {
          await ctx.replyWithVideo(
            target,
            captionPlain ? { caption: captionPlain } : undefined
          );
        } else {
          await ctx.replyWithPhoto(
            target,
            captionPlain ? { caption: captionPlain } : undefined
          );
        }
        return true;
      }
    };

    try {
      await sendWith(media.publicUrl);
      if (combineSingleMediaCaption) combinedDelivered = true;
    } catch {
      // Fallback: download bytes and upload directly via InputFile if Telegram cannot fetch URL
      try {
        const res = await fetch(media.publicUrl);
        if (res.ok) {
          const buf = Buffer.from(await res.arrayBuffer());
          const file = new InputFile(buf, media.fileName);
          await sendWith(file);
          if (combineSingleMediaCaption) combinedDelivered = true;
        }
      } catch {
        // Non-fatal; text reply still follows
      }
    }
  }

  if (combinedDelivered) {
    return;
  }

  if (turn.pendingDrafts.length > 0) {
    const draft = turn.pendingDrafts[0];
    const keyboard = new InlineKeyboard()
      .text("Approve & Post", `approve:${draft.id}`)
      .text("Cancel", `cancel:${draft.id}`);

    try {
      await ctx.reply(htmlText, { parse_mode: "HTML", reply_markup: keyboard });
    } catch {
      await ctx.reply(turn.replyText, { reply_markup: keyboard });
    }
  } else {
    try {
      await ctx.reply(htmlText, { parse_mode: "HTML" });
    } catch {
      await ctx.reply(turn.replyText);
    }
  }
}
