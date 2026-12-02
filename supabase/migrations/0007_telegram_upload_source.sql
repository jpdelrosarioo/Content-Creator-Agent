-- Allow 'telegram_upload' as a distinct Media Source alongside 'phone_gallery'
alter table public.media_items
  drop constraint if exists media_items_source_check;

alter table public.media_items
  add constraint media_items_source_check
  check (source in ('google_drive', 'telegram_vault', 'google_photos', 'phone_gallery', 'telegram_upload'));
