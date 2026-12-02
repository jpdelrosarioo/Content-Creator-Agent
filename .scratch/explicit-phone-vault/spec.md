Status: resolved

# Spec: Explicit Phone Vault & Separate Telegram Uploads

## Problem Statement

As a **Creator** using CreatorPilot from Telegram, asking the assistant for photos from my **Phone Gallery** has been confusing and unreliable: chat-sent photos were mixed under `phone_gallery`, empty **Phone Gallery** queries risked leaking **Google Drive** or **Google Photos** items, and sending an album of 5–10 photos at once in Telegram spammed the chat with one separate confirmation reply per photo.

## Solution

Establish strict, unambiguous boundaries across all four **Media Sources** (**Phone Gallery**, **Telegram Upload**, **Google Photos**, and **Google Drive**) without requiring a native mobile app (per ADR-0001):

- Photos and videos sent directly inside Telegram chat are stored under a dedicated **Telegram Upload** source (`telegram_upload`), while explicit uploads from the web vault and mobile Share Sheet remain under **Phone Gallery** (`phone_gallery`).
- Multi-photo albums sent in Telegram (sharing a `media_group_id`) are debounced and acknowledged with a single combined summary reply.
- Searching the **Media Vault** for **Phone Gallery** never silently falls back to **Google Drive**, **Google Photos**, or **Telegram Upload**; when **Phone Gallery** is empty but **Telegram Upload** contains items, the assistant reports 0 **Phone Gallery** items and offers to show the latest **Telegram Upload**.
- The web **Media Vault** UI displays distinct badges and filter pills for both **Phone Gallery** and **Telegram Upload**.

## User Stories

1. As a **Creator**, I want photos I send directly in Telegram chat to be stored as **Telegram Upload**, so that chat-sent media is clearly distinguished from web/Share Sheet **Phone Gallery** uploads.
2. As a **Creator**, I want videos I send directly in Telegram chat to be stored as **Telegram Upload**, so that chat-sent clips are searchable by source.
3. As a **Creator**, I want uncompressed image/video documents I send in Telegram chat to be stored as **Telegram Upload**, so that full-resolution phone files preserve their quality and source.
4. As a **Creator**, I want photos and videos I upload via the web vault or mobile Share Sheet to remain stored as **Phone Gallery**, so that explicit phone imports keep their own **Media Source**.
5. As a **Creator**, I want sending 5–10 photos at once as a Telegram album to produce a single combined confirmation message listing all saved vault numbers, so that my chat is not spammed with 10 separate replies.
6. As a **Creator**, I want single photos or videos sent outside an album in Telegram to still receive an immediate individual confirmation, so that quick one-off sends feel responsive.
7. As a **Creator**, I want asking the assistant for my **Phone Gallery** when it has 0 items to report 0 **Phone Gallery** items instead of returning **Google Drive** or **Google Photos** items, so that I can trust source-specific answers.
8. As a **Creator**, I want the assistant to proactively notice when **Phone Gallery** is empty while **Telegram Upload** has items and ask if I want to see my latest **Telegram Upload**, so that I am not stuck in a dead end when I meant photos I sent in chat.
9. As a **Creator**, I want to ask the assistant specifically for my **Telegram Uploads** (e.g. "show my latest Telegram upload"), so that I can retrieve chat-sent media directly.
10. As a **Creator**, I want general searches that do not specify a **Media Source** (e.g. "find my latest photo") to search across all active **Media Sources**, so that everyday queries still find my newest content.
11. As a **Creator**, I want to filter my web **Media Vault** by **Phone Gallery** or **Telegram** separately and see clear source badges on each card, so that I can visually tell where every item came from.
12. As a **Creator**, I want dormant phone-sync token API endpoints to remain intact without breaking existing database migrations, so that a future native companion app remains possible if we revisit ADR-0001.

## Implementation Decisions

- **Database Schema:** Add a new migration extending the `media_items` source check constraint to allow `'telegram_upload'` alongside `'google_drive'`, `'telegram_vault'`, `'google_photos'`, and `'phone_gallery'`. Keep `phone_sync_tokens` and prior migrations untouched.
- **Domain Types:** Add `'telegram_upload'` to the `MediaItem` source union type.
- **Media Vault Search Logic:** Extract a pure, testable query/result builder behind the `search_gallery` tool that:
  - Accepts `source` values `'phone_gallery'`, `'telegram_upload'`, `'google_photos'`, `'google_drive'`, or `'all'`.
  - Computes `unindexed_count` strictly within the active source filter.
  - When `source === 'phone_gallery'` matches 0 items, counts active `telegram_upload` items and emits a structured hint: if `telegram_upload` items exist, instruct the assistant to report 0 **Phone Gallery** items and offer to show the latest **Telegram Upload**; otherwise invite the **Creator** to upload via `/gallery` or send media in Telegram. Never fall back to **Google Drive** or **Google Photos**.
- **Telegram Album Batcher:** Extract a focused album-batching coordinator used by the Telegram bot's photo, video, and media-document handlers:
  - Items without a `media_group_id` flush immediately with a single-item reply.
  - Items sharing a `media_group_id` accumulate in memory and flush once after a short debounce window (~1.2 seconds) with one combined summary message listing saved `#N` vault numbers, skipped duplicates, and any errors.
  - All Telegram chat-sent media is saved with `source: 'telegram_upload'`.
- **Assistant Instructions:** Update the system prompt so the assistant knows all four **Media Sources** and respects strict source boundaries and the empty-**Phone Gallery** → offer-**Telegram Upload** rule.
- **Web Media Vault UI:** Add a `Telegram` filter pill and a distinct `Telegram Upload` badge alongside `Phone Gallery`, `Google Photos`, and `Google Drive`.
- **Dormant Sync Routes:** Leave existing phone-sync token endpoints untouched and dormant per ADR-0001.

## Testing Decisions

- **Good tests verify external behavior, not implementation details:** Tests drive the public interfaces of the vault search logic and the album batcher with deterministic fixtures and fake/short timers, asserting returned payloads and emitted replies rather than internal state.
- **Modules tested:**
  1. **Media Vault Search Seam:** Pure source-filtering, scoped `unindexed_count`, and empty-source hint behavior across all four **Media Sources** (verifying zero cross-source leakage and the empty-**Phone Gallery** → offer-**Telegram Upload** hint).
  2. **Telegram Album Batching Seam:** Single-message immediate flush, multi-item `media_group_id` debounced batching into one combined summary reply, and `source: 'telegram_upload'` tagging.
- **Test Runner & Prior Art:** The repository currently has no test files or third-party test runner. Use Node's built-in `node:test` and `node:assert/strict` executed via `npx tsx --test` (zero new dependencies).

## Out of Scope

- Automatic background Camera Roll sync on iOS or Android (explicitly rejected in ADR-0001).
- Native mobile companion app (Expo / React Native / Capacitor / Flutter).
- Cloud Camera-Uploads bridges (Dropbox / OneDrive).
- Deleting or modifying dormant phone-sync token routes.
- Pro AI photo/video editor features (deferred to a separate spec).

## Further Notes

- Database migration `0007_telegram_upload_source.sql` must be applied in Supabase before sending new Telegram media so the `media_items_source_check` constraint accepts `'telegram_upload'`.
- After implementation, restart `npm run agent` and send `/reset` in Telegram to clear any stale `last_interaction_id` conversation history.
