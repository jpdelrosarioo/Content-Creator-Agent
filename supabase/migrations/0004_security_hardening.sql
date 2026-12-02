-- Security Hardening Migration
-- 1. Lock down oauth_connections so authenticated clients cannot read encrypted tokens
--    or forge external_account_id / metadata directly via PostgREST.
--    All legitimate reads and writes go through server-side routes using service_role.
drop policy if exists "Users own oauth connections" on public.oauth_connections;

-- 2. Restrict telegram_links so clients cannot forge arbitrary telegram_chat_id bindings
--    directly via PostgREST (linking must go through the verified Telegram bot /start flow).
drop policy if exists "Users own telegram link" on public.telegram_links;

create policy "Users can view own telegram link" on public.telegram_links
  for select using (auth.uid() = user_id);

create policy "Users can delete own telegram link" on public.telegram_links
  for delete using (auth.uid() = user_id);

-- 3. Restrict media_items writes so clients cannot forge arbitrary public_url (SSRF)
--    or external_file_id values directly via PostgREST; uploads/syncs use server routes.
drop policy if exists "Users own media items" on public.media_items;

create policy "Users can view own media items" on public.media_items
  for select using (auth.uid() = user_id);

create policy "Users can delete own media items" on public.media_items
  for delete using (auth.uid() = user_id);

-- 4. Harden SECURITY DEFINER functions with pinned search_path and caller authorization.
create or replace function public.next_gallery_number(p_user_id uuid)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_next int;
begin
  if auth.role() <> 'service_role' and auth.uid() is distinct from p_user_id then
    raise exception 'Unauthorized';
  end if;

  perform pg_advisory_xact_lock(hashtext(p_user_id::text));
  select coalesce(max(gallery_number), 0) + 1
    into v_next
    from public.media_items
   where user_id = p_user_id;
  return v_next;
end;
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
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
