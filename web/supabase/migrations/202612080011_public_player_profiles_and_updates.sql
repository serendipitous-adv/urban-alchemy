-- Public player profiles and player-authored status updates.
-- Safe to rerun if a previous attempt partially applied.

alter table public.profiles add column if not exists cover_path text;

drop policy if exists "Profiles are visible to signed-in players" on public.profiles;
drop policy if exists "Profiles are publicly viewable" on public.profiles;
create policy "Profiles are publicly viewable" on public.profiles
  for select to anon, authenticated using (true);
grant select on public.profiles to anon, authenticated;

create table if not exists public.player_posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  body text not null default '',
  attachment_paths text[] not null default '{}'::text[],
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint player_posts_body_or_attachment check (length(trim(body)) > 0 or cardinality(attachment_paths) > 0),
  constraint player_posts_body_length check (length(body) <= 5000),
  constraint player_posts_attachment_limit check (cardinality(attachment_paths) <= 8)
);

create index if not exists player_posts_author_created_idx
  on public.player_posts (author_id, created_at desc);

drop trigger if exists player_posts_set_updated_at on public.player_posts;
create trigger player_posts_set_updated_at
  before update on public.player_posts
  for each row execute function public.ua_set_updated_at();

alter table public.player_posts enable row level security;
grant select, insert, update, delete on public.player_posts to authenticated;
grant select on public.player_posts to anon;

drop policy if exists "Player updates are publicly viewable" on public.player_posts;
drop policy if exists "Players create their own updates" on public.player_posts;
drop policy if exists "Players edit their own updates" on public.player_posts;
drop policy if exists "Players delete their own updates" on public.player_posts;

create policy "Player updates are publicly viewable" on public.player_posts
  for select to anon, authenticated using (true);
create policy "Players create their own updates" on public.player_posts
  for insert to authenticated with check (auth.uid() = author_id);
create policy "Players edit their own updates" on public.player_posts
  for update to authenticated using (auth.uid() = author_id) with check (auth.uid() = author_id);
create policy "Players delete their own updates" on public.player_posts
  for delete to authenticated using (auth.uid() = author_id);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'player-assets', 'player-assets', true, 10485760,
  array['image/jpeg','image/png','image/webp','image/gif','application/pdf','text/plain']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Players upload their own player assets" on storage.objects;
drop policy if exists "Players update their own player assets" on storage.objects;
drop policy if exists "Players delete their own player assets" on storage.objects;

create policy "Players upload their own player assets" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'player-assets' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "Players update their own player assets" on storage.objects
  for update to authenticated
  using (bucket_id = 'player-assets' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'player-assets' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "Players delete their own player assets" on storage.objects
  for delete to authenticated
  using (bucket_id = 'player-assets' and (storage.foldername(name))[1] = auth.uid()::text);
