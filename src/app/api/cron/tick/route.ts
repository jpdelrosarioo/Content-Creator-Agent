import { NextResponse } from "next/server";
import { runLiveAgentTick } from "@/lib/agent/crawler";
import { safeCompare } from "@/lib/security";

export const runtime = "nodejs";

/**
 * Production cron endpoint (invoke every minute via Vercel Cron or external scheduler).
 * Runs the same autonomous crawler as the local live daemon:
 * 1. Auto-crawls connected Google Drive galleries & notifies Telegram
 * 2. Dispatches due reminders
 * 3. Publishes due scheduled posts
 */
export async function GET(req: Request) {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) {
    return NextResponse.json(
      { error: "Cron secret is not configured." },
      { status: 503 }
    );
  }

  const auth = req.headers.get("authorization") || "";
  if (!safeCompare(auth, `Bearer ${cronSecret}`)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const result = await runLiveAgentTick();
    return NextResponse.json({
      ok: true,
      checkedAt: new Date().toISOString(),
      ...result,
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Crawler tick failed.",
      },
      { status: 500 }
    );
  }
}
