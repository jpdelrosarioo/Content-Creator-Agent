import { InlineKeyboard } from "grammy";
import { createAdminClient } from "@/lib/supabase/admin";
import { syncGoogleDriveGallery } from "@/lib/google/drive";
import { getTelegramBot } from "@/lib/telegram/bot";
import { publishPostDraftById, type OutgoingMediaAttachment } from "@/lib/agent/tools";
import { runCreatorAgentTurn } from "@/lib/agent/orchestrator";
import { analyzeUnindexedGalleryItems } from "@/lib/agent/media-analyzer";
import { markdownToTelegramHtml } from "@/lib/telegram/format";

export interface CrawlTickResult {
  galleriesChecked: number;
  newMediaFound: number;
  routinesExecuted: number;
  remindersSent: number;
  postsPublished: number;
}

function getLocalHHMM(date: Date, timezone: string): { hhmm: string; dayKey: string } {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(date);

    const get = (type: string) =>
      parts.find((p) => p.type === type)?.value || "00";
    return {
      hhmm: `${get("hour")}:${get("minute")}`,
      dayKey: `${get("year")}-${get("month")}-${get("day")}`,
    };
  } catch {
    return {
      hhmm: date.toISOString().slice(11, 16),
      dayKey: date.toISOString().slice(0, 10),
    };
  }
}

async function logActivity(
  userId: string,
  kind: string,
  summary: string,
  metadata: Record<string, unknown> = {}
) {
  const supabase = createAdminClient();
  await supabase
    .from("agent_activity")
    .insert({ user_id: userId, kind, summary, metadata })
    .then(() => {}, () => {});
}

async function pushTurnToTelegram(
  chatId: number,
  prefix: string,
  turn: {
    replyText: string;
    pendingDrafts: Array<{ id: string }>;
    mediaToSend?: OutgoingMediaAttachment[];
  }
) {
  const bot = getTelegramBot();

  for (const media of turn.mediaToSend || []) {
    const caption = media.caption?.slice(0, 1024);
    if (media.mimeType.startsWith("video/")) {
      await bot.api
        .sendVideo(chatId, media.publicUrl, caption ? { caption } : undefined)
        .catch(() => {});
    } else {
      await bot.api
        .sendPhoto(chatId, media.publicUrl, caption ? { caption } : undefined)
        .catch(() => {});
    }
  }

  const message = `${prefix}\n\n${turn.replyText}`.trim();
  const htmlMessage = markdownToTelegramHtml(message);

  if (turn.pendingDrafts.length > 0) {
    const draft = turn.pendingDrafts[0];
    const keyboard = new InlineKeyboard()
      .text("Approve & Post", `approve:${draft.id}`)
      .text("Cancel", `cancel:${draft.id}`);
    await bot.api
      .sendMessage(chatId, htmlMessage, {
        parse_mode: "HTML",
        reply_markup: keyboard,
      })
      .catch(() =>
        bot.api.sendMessage(chatId, message, { reply_markup: keyboard }).catch(() => {})
      );
  } else {
    await bot.api
      .sendMessage(chatId, htmlMessage, { parse_mode: "HTML" })
      .catch(() => bot.api.sendMessage(chatId, message).catch(() => {}));
  }
}

/**
 * OpenAI Dots-inspired autonomous background tick:
 * 1. Crawls all connected Google Drive gallery folders for new videos/photos,
 *    assigns #N, and triggers any active `on_new_media` routines (or notifies Telegram).
 * 2. Executes due `daily_time` routines (e.g., Morning Briefing).
 * 3. Dispatches due Telegram reminders.
 * 4. Publishes due scheduled social posts.
 */
export async function runLiveAgentTick(): Promise<CrawlTickResult> {
  const supabase = createAdminClient();
  const bot = getTelegramBot();
  const now = new Date();
  const nowIso = now.toISOString();

  let galleriesChecked = 0;
  let newMediaFound = 0;
  let routinesExecuted = 0;
  let remindersSent = 0;
  let postsPublished = 0;

  // 1. Auto-crawl all connected Google Drive accounts (entire Drive or optional folder) + trigger `on_new_media` routines
  const { data: googleConns } = await supabase
    .from("oauth_connections")
    .select("user_id, metadata")
    .eq("provider", "google");

  for (const conn of googleConns || []) {
    galleriesChecked++;
    try {
      const { newItems } = await syncGoogleDriveGallery(conn.user_id);
      if (newItems.length > 0) {
        newMediaFound += newItems.length;

        // Proactively analyze & tag up to 3 newly crawled items so the agent already knows what's inside
        await analyzeUnindexedGalleryItems(conn.user_id, 3).catch(() => {});

        await logActivity(
          conn.user_id,
          "crawl",
          `Discovered ${newItems.length} new gallery item(s): ${newItems.map((i) => `#${i.galleryNumber}`).join(", ")}`
        );

        const [{ data: tgLink }, { data: mediaRoutines }] = await Promise.all([
          supabase
            .from("telegram_links")
            .select("telegram_chat_id")
            .eq("user_id", conn.user_id)
            .maybeSingle(),
          supabase
            .from("agent_routines")
            .select("*")
            .eq("user_id", conn.user_id)
            .eq("trigger_type", "on_new_media")
            .eq("enabled", true),
        ]);

        if (tgLink?.telegram_chat_id) {
          if (mediaRoutines && mediaRoutines.length > 0) {
            // Execute autonomous Dots `on_new_media` routine for each newly discovered item
            for (const routine of mediaRoutines) {
              const itemSummary = newItems
                .map((i) => `#${i.galleryNumber} (${i.fileName})`)
                .join(", ");
              try {
                const turn = await runCreatorAgentTurn({
                  userId: conn.user_id,
                  isBackgroundRoutine: true,
                  text: `[Autonomous Routine "${routine.name}" triggered by new gallery media: ${itemSummary}]\nFollow this user instruction: ${routine.instruction}`,
                });
                await pushTurnToTelegram(
                  tgLink.telegram_chat_id,
                  `[Routine: ${routine.name}]`,
                  turn
                );
                await supabase
                  .from("agent_routines")
                  .update({ last_run_at: nowIso })
                  .eq("id", routine.id);
                await logActivity(
                  conn.user_id,
                  "routine",
                  `Ran "${routine.name}" for ${itemSummary}`
                );
                routinesExecuted++;
              } catch (err) {
                console.error(
                  `[crawler] on_new_media routine error:`,
                  err instanceof Error ? err.message : err
                );
              }
            }
          } else {
            // Default proactive ping when no custom on_new_media routine is set
            const lines = newItems.map((item) => {
              const kind = item.mimeType.startsWith("video/")
                ? "Video"
                : "Photo";
              return `• **${kind} #${item.galleryNumber}** — \`${item.fileName}\``;
            });
            await bot.api
              .sendMessage(
                tgLink.telegram_chat_id,
                `New media detected in your Gallery!\n${lines.join("\n")}\n\nSend a voice note or text like "Post #${newItems[0].galleryNumber} to TikTok and Instagram" whenever you're ready.`,
                { parse_mode: "Markdown" }
              )
              .catch(() => {});
          }
        }
      }
    } catch (err) {
      console.error(
        `[crawler] Drive sync error for user ${conn.user_id}:`,
        err instanceof Error ? err.message : err
      );
    }
  }

  // 2. Execute due `daily_time` autonomous routines (e.g., Morning Briefing)
  const { data: dailyRoutines } = await supabase
    .from("agent_routines")
    .select("*, profiles(timezone)")
    .eq("trigger_type", "daily_time")
    .eq("enabled", true);

  for (const routine of dailyRoutines || []) {
    if (!routine.schedule_time) continue;
    const tz =
      (routine.profiles as { timezone?: string } | null)?.timezone ||
      "Asia/Manila";
    const { hhmm, dayKey } = getLocalHHMM(now, tz);
    const targetHHMM = String(routine.schedule_time).slice(0, 5);

    // Check if current local HH:MM matches AND hasn't already run today
    if (hhmm !== targetHHMM) continue;
    if (routine.last_run_at) {
      const lastDay = getLocalHHMM(new Date(routine.last_run_at), tz).dayKey;
      if (lastDay === dayKey) continue;
    }

    const { data: tgLink } = await supabase
      .from("telegram_links")
      .select("telegram_chat_id")
      .eq("user_id", routine.user_id)
      .maybeSingle();

    if (!tgLink?.telegram_chat_id) continue;

    try {
      const turn = await runCreatorAgentTurn({
        userId: routine.user_id,
        isBackgroundRoutine: true,
        text: `[Scheduled Daily Routine "${routine.name}" at ${hhmm} ${tz}]\nFollow this user instruction: ${routine.instruction}`,
      });
      await pushTurnToTelegram(
        tgLink.telegram_chat_id,
        `[${routine.name}]`,
        turn
      );
      await supabase
        .from("agent_routines")
        .update({ last_run_at: nowIso })
        .eq("id", routine.id);
      await logActivity(
        routine.user_id,
        "routine",
        `Ran daily routine "${routine.name}"`
      );
      routinesExecuted++;
    } catch (err) {
      console.error(
        `[crawler] daily_time routine error:`,
        err instanceof Error ? err.message : err
      );
    }
  }

  // 3. Dispatch due reminders
  const { data: dueReminders } = await supabase
    .from("reminders")
    .select("*")
    .eq("status", "pending")
    .lte("remind_at", nowIso)
    .limit(50);

  for (const rem of dueReminders || []) {
    const { data: link } = await supabase
      .from("telegram_links")
      .select("telegram_chat_id")
      .eq("user_id", rem.user_id)
      .maybeSingle();

    if (link?.telegram_chat_id) {
      const text = `Reminder: ${rem.title}${rem.notes ? `\n${rem.notes}` : ""}`;
      await bot.api.sendMessage(link.telegram_chat_id, text).catch(() => {});
      remindersSent++;
    }

    await supabase
      .from("reminders")
      .update({ status: "sent" })
      .eq("id", rem.id);
    await logActivity(rem.user_id, "reminder", `Sent reminder: ${rem.title}`);
  }

  // 4. Dispatch due scheduled posts
  const { data: dueDrafts } = await supabase
    .from("post_drafts")
    .select("id, user_id")
    .eq("status", "scheduled")
    .lte("scheduled_for", nowIso)
    .limit(20);

  for (const draft of dueDrafts || []) {
    try {
      await publishPostDraftById(draft.user_id, draft.id);
      await logActivity(
        draft.user_id,
        "publish",
        `Published scheduled draft ${draft.id}`
      );
      postsPublished++;
    } catch (err) {
      console.error(
        `[crawler] Scheduled publish error for draft ${draft.id}:`,
        err instanceof Error ? err.message : err
      );
    }
  }

  return {
    galleriesChecked,
    newMediaFound,
    routinesExecuted,
    remindersSent,
    postsPublished,
  };
}
