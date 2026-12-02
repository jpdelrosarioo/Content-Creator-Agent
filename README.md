# CreatorPilot — Voice-First AI Agent for Content Creators

A multi-user SaaS MVP combining a **Telegram AI Agent** (powered by `gemini-4-hydrogen` via `@google/genai` Interactions API) with a **Next.js Web Dashboard** for:

- **Hybrid Numbered Gallery (`#1, #2, #3...`)**: Permission-scoped Google Drive folder sync + Telegram Chat Media Vault.
- **Multimodal Video Understanding**: Gemini watches/listens to your numbered video and tailors captions, titles, and hashtags to your Brand Voice.
- **6-Platform Publishing**: TikTok, Instagram, YouTube, Facebook, X/Twitter, and LinkedIn via the Late Unified Social API (`SocialPublisher` abstraction).
- **1-Tap Telegram Approval (or Hands-Free Auto-Post)**: Preview captions with inline `Approve & Post` / `Cancel` buttons.
- **Beyond Social Media**: Google Calendar event management and Telegram smart reminders.

## Quick Start

1. **Copy environment variables**:
   ```bash
   cp .env.example .env.local
   ```
   Fill in your Supabase, Gemini, Telegram Bot (`@BotFather`), Google OAuth, and Late API keys.

2. **Initialize Supabase database**:
   Run `supabase/migrations/0001_initial_schema.sql` in the Supabase SQL Editor.

3. **Run the dev server**:
   ```bash
   npm run dev
   ```

4. **Register your Telegram webhook** (once deployed or exposed via ngrok/Cloudflare Tunnel):
   ```bash
   curl -X POST "https://api.telegram.org/bot<TELEGRAM_BOT_TOKEN>/setWebhook" \
     -H "Content-Type: application/json" \
     -d '{"url":"https://your-domain.com/api/telegram/webhook","secret_token":"<TELEGRAM_WEBHOOK_SECRET>"}'
   ```

5. **Schedule the background worker**:
   Invoke `GET /api/cron/tick` every minute with header `Authorization: Bearer <CRON_SECRET>` (e.g. via Vercel Cron) to dispatch due reminders and scheduled posts.
