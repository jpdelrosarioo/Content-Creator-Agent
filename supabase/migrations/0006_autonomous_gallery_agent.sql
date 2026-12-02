-- Autonomous Gallery Agent metadata (tags, mood, viral score, platform fit, aspect ratio, archive flag)
alter table public.media_items
  add column if not exists ai_tags text[] not null default '{}',
  add column if not exists ai_mood text,
  add column if not exists ai_quality_score int check (ai_quality_score between 1 and 10),
  add column if not exists best_platforms text[] not null default '{}',
  add column if not exists aspect_ratio text,
  add column if not exists is_archived boolean not null default false;

create index if not exists idx_media_items_ai_tags
  on public.media_items using gin (ai_tags);

create index if not exists idx_media_items_user_active_score
  on public.media_items (user_id, is_archived, ai_quality_score desc nulls last, gallery_number desc);
