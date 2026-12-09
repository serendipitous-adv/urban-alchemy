-- Private player association lists.
-- Players can inspect their own incoming and outgoing follows; no public graph
-- or public follower/following counts are exposed.

create or replace function public.ua_list_my_player_followers()
returns table (
  id uuid,
  handle text,
  display_name text,
  avatar_path text,
  followed_at timestamptz
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select p.id, p.handle, p.display_name, p.avatar_path, f.created_at
  from public.player_follows f
  join public.profiles p on p.id = f.follower_id
  where f.followed_id = auth.uid()
  order by f.created_at desc, p.display_name asc;
$$;

create or replace function public.ua_list_my_player_following()
returns table (
  id uuid,
  handle text,
  display_name text,
  avatar_path text,
  followed_at timestamptz
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select p.id, p.handle, p.display_name, p.avatar_path, f.created_at
  from public.player_follows f
  join public.profiles p on p.id = f.followed_id
  where f.follower_id = auth.uid()
  order by f.created_at desc, p.display_name asc;
$$;

revoke all on function public.ua_list_my_player_followers() from public, anon;
revoke all on function public.ua_list_my_player_following() from public, anon;
grant execute on function public.ua_list_my_player_followers() to authenticated;
grant execute on function public.ua_list_my_player_following() to authenticated;
