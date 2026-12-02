-- CreatorPilot: OpenAI Dots-Inspired Persistent Memory, Autonomous Routines & Activity Log
-- Run this in your Supabase SQL Editor after 0001_initial_schema.sql

-- 1. Persistent Working Memory (survives /reset and spans all sessions)
create table if not exists public.agent_memories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  category text not null default 'preference' check (
    category in ('preference', 'brand_fact', 'sponsor', 'content_idea', 'rule')
  ),
  content text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_agent_memories_user
  on public.agent_memories (user_id, created_at desc);

-- 2. Autonomous Routines & Event Triggers (like OpenAI Dots ongoing goals)
-- trigger_type:
--   'on_new_media' -> fires automatically whenever the live crawler finds a new Gallery video/photo
--   'daily_time'   -> fires once per day at schedule_time (HH:MM in user's timezone)
create table if not exists public.agent_routines (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  trigger_type text not null check (trigger_type in ('on_new_media', 'daily_time')),
  schedule_time text, -- e.g. '08:00' for daily_time
  instruction text not null, -- Natural language goal the Dot executes autonomously
  enabled boolean not null default true,
  last_run_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_agent_routines_active
  on public.agent_routines (user_id, trigger_type, enabled)
  where enabled = true;

-- 3. Autonomous Activity Feed (audit trail of what the Dot did in the background)
create table if not exists public.agent_activity (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null, -- 'crawl', 'routine', 'memory', 'publish', 'reminder'
  summary text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_agent_activity_user
  on public.agent_activity (user_id, created_at desc);

-- Row Level Security
alter table public.agent_memories enable row level security;
alter table public.agent_routines enable row level security;
alter table public.agent_activity enable row level security;

create policy "Users own agent memories" on public.agent_memories
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users own agent routines" on public.agent_routines
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users own agent activity" on public.agent_activity
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
