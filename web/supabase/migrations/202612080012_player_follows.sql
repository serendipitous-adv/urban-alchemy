-- Private, directional player follows. Players can read and manage only their own outgoing follows.
-- Safe to rerun; no public follower graph or notification side effects are introduced here.

create table if not exists public.player_follows (
  follower_id uuid not null references public.profiles(id) on delete cascade,
  followed_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint player_follows_pk primary key (follower_id, followed_id),
  constraint player_follows_no_self_follow check (follower_id <> followed_id)
);

create index if not exists player_follows_followed_idx
  on public.player_follows (followed_id, created_at desc);

alter table public.player_follows enable row level security;
grant select, insert, delete on public.player_follows to authenticated;

drop policy if exists "Players read their own follows" on public.player_follows;
drop policy if exists "Players create their own follows" on public.player_follows;
drop policy if exists "Players remove their own follows" on public.player_follows;

create policy "Players read their own follows" on public.player_follows
  for select to authenticated using (auth.uid() = follower_id);
create policy "Players create their own follows" on public.player_follows
  for insert to authenticated with check (auth.uid() = follower_id and follower_id <> followed_id);
create policy "Players remove their own follows" on public.player_follows
  for delete to authenticated using (auth.uid() = follower_id);
