-- Remove social artifacts left behind by anonymous guest sessions that are
-- no longer recoverable on the player's device. Registered accounts are never
-- included, even if they were originally created as guests.

create table if not exists public.guest_session_activity (
  user_id uuid primary key references auth.users(id) on delete cascade,
  last_seen_at timestamptz not null default now()
);

alter table public.guest_session_activity enable row level security;
revoke all on public.guest_session_activity from public, anon, authenticated;

create or replace function public.ua_cleanup_abandoned_guest_follows()
returns integer
language plpgsql
security definer
set search_path = ''
as $ua_cleanup_abandoned_guest_follows$
declare
  v_removed integer := 0;
begin
  -- The latest heartbeat wins; old guest accounts without a heartbeat use
  -- their creation time so pre-migration abandoned sessions are also swept.
  with stale_guests as (
    select u.id
    from auth.users u
    left join public.guest_session_activity a on a.user_id = u.id
    where u.is_anonymous is true
      and coalesce(a.last_seen_at, u.created_at) < now() - interval '30 days'
  ),
  removed_notifications as (
    delete from public.platform_notifications n
    using stale_guests g
    where n.event_type = 'player_followed'
      and (n.actor_id = g.id or n.user_id = g.id)
    returning n.id
  ),
  removed_follows as (
    delete from public.player_follows f
    using stale_guests g
    where f.follower_id = g.id or f.followed_id = g.id
    returning f.follower_id
  ),
  removed_activity as (
    delete from public.guest_session_activity a
    using stale_guests g
    where a.user_id = g.id
    returning a.user_id
  )
  select count(*) into v_removed from removed_follows;

  return v_removed;
end;
$ua_cleanup_abandoned_guest_follows$;

create or replace function public.ua_touch_guest_session()
returns void
language plpgsql
security definer
set search_path = ''
as $ua_touch_guest_session$
declare
  v_user_id uuid := auth.uid();
  v_is_anonymous boolean;
begin
  if v_user_id is null then
    raise exception 'A signed-in guest session is required.';
  end if;

  select u.is_anonymous
    into v_is_anonymous
  from auth.users u
  where u.id = v_user_id;

  if coalesce(v_is_anonymous, false) is not true then
    delete from public.guest_session_activity where user_id = v_user_id;
    return;
  end if;

  insert into public.guest_session_activity (user_id, last_seen_at)
  values (v_user_id, now())
  on conflict (user_id) do update
    set last_seen_at = excluded.last_seen_at;

  -- Also sweep stale records during normal guest traffic, so cleanup does not
  -- depend solely on the optional scheduled job.
  perform public.ua_cleanup_abandoned_guest_follows();
end;
$ua_touch_guest_session$;

revoke all on function public.ua_cleanup_abandoned_guest_follows() from public, anon, authenticated;
grant execute on function public.ua_cleanup_abandoned_guest_follows() to service_role;
revoke all on function public.ua_touch_guest_session() from public, anon;
grant execute on function public.ua_touch_guest_session() to authenticated;

-- Run hourly when Supabase's pg_cron extension is enabled. The RPC above also
-- performs cleanup on normal guest activity as a fallback.
do $ua_schedule_guest_cleanup$
declare
  v_job_exists boolean := false;
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    execute 'select exists (select 1 from cron.job where jobname = ''ua-cleanup-abandoned-guest-follows'')'
      into v_job_exists;
    if not v_job_exists then
      execute $schedule$
        select cron.schedule(
          'ua-cleanup-abandoned-guest-follows',
          '0 * * * *',
          'select public.ua_cleanup_abandoned_guest_follows();'
        )
      $schedule$;
    end if;
  end if;
exception when others then
  raise notice 'Guest follow cleanup cron was not scheduled; guest traffic will still run cleanup: %', sqlerrm;
end;
$ua_schedule_guest_cleanup$;
