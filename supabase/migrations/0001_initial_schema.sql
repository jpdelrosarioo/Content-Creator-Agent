-- Creator AI Agent — Supabase PostgreSQL Schema
-- Run this in Supabase SQL Editor or via `supabase db push`

create extension if not exists "pgcrypto";

-- 1. User profiles (mirrors auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text,
  timezone text not null default 'Asia/Manila',
  auto_post_enabled boolean not null default false,
  morning_briefing_time time default '08:00:00',
  morning_briefing_enabled boolean not null default true,
  last_interaction_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Telegram Account Linking (1-click deep-link tokens + active link)
create table if not exists public.telegram_link_tokens (
  token text primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.telegram_links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles(id) on delete cascade,
  telegram_chat_id bigint not null unique,
  telegram_username text,
  linked_at timestamptz not null default now()
);

-- 3. Creator Brand Voice Profiles
create table if not exists public.brand_profiles (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  niche text not null default 'Content Creation & Lifestyle',
  tone_guidelines text not null default 'Authentic, engaging, concise, and creator-friendly.',
  default_language text not null default 'English',
  signature_hashtags text[] not null default '{}',
  platform_rules jsonb not null default '{
    "tiktok": "Short punchy hook in first line, conversational tone, 3-5 trending hashtags.",
    "instagram": "Engaging hook + micro-story, clear CTA, 5-8 niche hashtags.",
    "youtube": "SEO-friendly title under 90 chars + concise description with keywords and #Shorts if vertical.",
    "facebook": "Warm conversational post encouraging comments and shares.",
    "twitter": "Concise under 260 chars, punchy takeaway, 1-2 hashtags max.",
    "linkedin": "Professional storytelling, actionable insight, clean line breaks, 3 industry hashtags."
  }'::jsonb,
  updated_at timestamptz not null default now()
);

-- 4. OAuth Connections (Google Drive/Calendar + Late Unified Social API)
create table if not exists public.oauth_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  provider text not null check (provider in ('google', 'late_social')),
  external_account_id text,
  encrypted_access_token text,
  encrypted_refresh_token text,
  scopes text[] not null default '{}',
  metadata jsonb not null default '{}'::jsonb,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, provider)
);

-- 5. Hybrid Numbered Media Gallery (Google Drive + Telegram Vault)
create table if not exists public.media_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  gallery_number int not null,
  source text not null check (source in ('google_drive', 'telegram_vault')),
  external_file_id text,
  storage_path text,
  public_url text,
  thumbnail_url text,
  file_name text not null,
  mime_type text not null,
  file_size_bytes bigint,
  duration_sec int,
  ai_summary text,
  posted_platforms text[] not null default '{}',
  created_at timestamptz not null default now(),
  unique (user_id, gallery_number)
);

create index if not exists idx_media_items_user_num on public.media_items (user_id, gallery_number desc);

-- Atomic per-user gallery number allocator
create or replace function public.next_gallery_number(p_user_id uuid)
returns int
language plpgsql
security definer
as $$
declare
  v_next int;
begin
  perform pg_advisory_xact_lock(hashtext(p_user_id::text));
  select coalesce(max(gallery_number), 0) + 1
    into v_next
    from public.media_items
   where user_id = p_user_id;
  return v_next;
end;
$$;

-- 6. Social Post Drafts & Scheduled Queue
create table if not exists public.post_drafts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  media_item_id uuid not null references public.media_items(id) on delete cascade,
  platforms text[] not null,
  platform_payloads jsonb not null default '{}'::jsonb,
  status text not null default 'pending_approval' check (
    status in ('pending_approval', 'scheduled', 'publishing', 'published', 'failed', 'cancelled')
  ),
  scheduled_for timestamptz,
  publish_results jsonb not null default '{}'::jsonb,
  telegram_message_id bigint,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_post_drafts_scheduled
  on public.post_drafts (status, scheduled_for)
  where status = 'scheduled';

-- 7. Smart Reminders (Non-Social Agent Capability)
create table if not exists public.reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  notes text,
  remind_at timestamptz not null,
  status text not null default 'pending' check (status in ('pending', 'sent', 'cancelled')),
  created_at timestamptz not null default now()
);

create index if not exists idx_reminders_due
  on public.reminders (status, remind_at)
  where status = 'pending';

-- 8. Row Level Security (RLS)
alter table public.profiles enable row level security;
alter table public.telegram_link_tokens enable row level security;
alter table public.telegram_links enable row level security;
alter table public.brand_profiles enable row level security;
alter table public.oauth_connections enable row level security;
alter table public.media_items enable row level security;
alter table public.post_drafts enable row level security;
alter table public.reminders enable row level security;

create policy "Users own profile" on public.profiles
  for all using (auth.uid() = id) with check (auth.uid() = id);
create policy "Users own link tokens" on public.telegram_link_tokens
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users own telegram link" on public.telegram_links
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users own brand profile" on public.brand_profiles
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users own oauth connections" on public.oauth_connections
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users own media items" on public.media_items
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users own post drafts" on public.post_drafts
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users own reminders" on public.reminders
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Auto-create profile & brand_profile on Supabase signup
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, new.raw_user_meta_data->>'full_name')
  on conflict (id) do nothing;

  insert into public.brand_profiles (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- Storage bucket for Telegram Vault uploads
insert into storage.buckets (id, name, public)
values ('media-vault', 'media-vault', true)
on conflict (id) do nothing;
