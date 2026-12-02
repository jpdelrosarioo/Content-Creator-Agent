import { webhookCallback } from "grammy";
import { getTelegramBot } from "@/lib/telegram/bot";
import { safeCompare } from "@/lib/security";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!secret) {
    return new Response("Webhook secret is not configured.", { status: 503 });
  }

  const header = req.headers.get("x-telegram-bot-api-secret-token") || "";
  if (!safeCompare(header, secret)) {
    return new Response("Unauthorized", { status: 401 });
  }

  const bot = getTelegramBot();
  const handleUpdate = webhookCallback(bot, "std/http");
  return handleUpdate(req);
}
