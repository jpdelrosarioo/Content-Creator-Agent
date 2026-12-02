-- 1. Allow 'phone_gallery' as a media_items source
alter table public.media_items
  drop constraint if exists media_items_source_check;

alter table public.media_items
  add constraint media_items_source_check
  check (source in ('google_drive', 'telegram_vault', 'google_photos', 'phone_gallery'));

-- 2. Index for fast deduplication of synced phone gallery items (by content hash / external_file_id)
create index if not exists idx_media_items_user_source_ext
  on public.media_items (user_id, source, external_file_id)
  where external_file_id is not null;

-- 3. Personal Phone Sync tokens for iOS Shortcuts / Android auto-sync (only SHA-256 hash stored)
create table if not exists public.phone_sync_tokens (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  token_hash text not null unique,
  token_prefix text not null,
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);

alter table public.phone_sync_tokens enable row level security;
-- All reads/writes go through server-side API routes using service_role (matching 0004_security_hardening.sql).
