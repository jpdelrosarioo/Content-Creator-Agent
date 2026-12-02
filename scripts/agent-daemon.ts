import dotenv from "dotenv";
import path from "path";

// Load .env.local before importing app modules
dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });

import { getTelegramBot } from "../src/lib/telegram/bot";
import { runLiveAgentTick } from "../src/lib/agent/crawler";
import { isDirectXConfigured } from "../src/lib/social/x-direct-adapter";

const CRAWL_INTERVAL_MS = 30_000; // Crawl connected galleries & reminders every 30s

async function main() {
  console.log("🚀 Starting CreatorPilot Live Agent Daemon...");
  console.log(
    `⚙️  Model: ${process.env.GEMINI_MODEL || "gemini-3.5-flash-lite"} | Direct X API: ${isDirectXConfigured() ? "ENABLED" : "DISABLED (using Late/Zernio)"}`
  );

  const bot = getTelegramBot();

  // Remove any webhook so local long-polling works immediately with zero ngrok/tunnel
  await bot.api.deleteWebhook({ drop_pending_updates: false });

  // Start background autonomous crawler loop
  let runningTick = false;
  const runTick = async () => {
    if (runningTick) return;
    runningTick = true;
    try {
      const res = await runLiveAgentTick();
      if (
        res.newMediaFound > 0 ||
        res.routinesExecuted > 0 ||
        res.remindersSent > 0 ||
        res.postsPublished > 0
      ) {
        console.log(
          `[crawler] Checked ${res.galleriesChecked} gallery(s) | +${res.newMediaFound} media | ${res.routinesExecuted} routine(s) | ${res.remindersSent} reminder(s) | ${res.postsPublished} scheduled post(s)`
        );
      }
    } catch (err) {
      console.error("[crawler] Tick failed:", err);
    } finally {
      runningTick = false;
    }
  };

  // Run once immediately, then every 30 seconds
  void runTick();
  const timer = setInterval(() => void runTick(), CRAWL_INTERVAL_MS);

  const shutdown = () => {
    console.log("\n🛑 Stopping CreatorPilot Live Agent Daemon...");
    clearInterval(timer);
    bot.stop();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);

  console.log(
    `🤖 Telegram bot is LIVE (long-polling) & Gallery crawler is watching every ${CRAWL_INTERVAL_MS / 1000}s.`
  );
  await bot.start({
    onStart: (botInfo) => {
      console.log(`✅ Connected as @${botInfo.username} — ready for voice & text commands!`);
    },
  });
}

main().catch((err) => {
  console.error("Fatal daemon error:", err);
  process.exit(1);
});
