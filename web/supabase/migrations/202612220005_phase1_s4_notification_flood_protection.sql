-- Phase 1 / S4: apply notification throttling inside PostgreSQL so every
-- notification source (including SECURITY DEFINER triggers) shares one guard.
create index if not exists platform_notifications_rate_guard_idx
  on public.platform_notifications(user_id, event_type, actor_id, created_at desc);

create or replace function public.ua_guard_notification_flood()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_recent_count integer;
  v_duplicate_exists boolean;
begin
  if new.user_id is null then
    return null;
  end if;

  -- Serialize writes for a recipient so concurrent notification sources cannot
  -- all pass the same per-recipient rate check.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(new.user_id::text, 0)
  );

  select count(*) into v_recent_count
  from public.platform_notifications n
  where n.user_id = new.user_id
    and n.created_at > now() - interval '10 minutes';

  if v_recent_count >= 40 then
    return null;
  end if;

  -- Collapse rapid repeats from the same actor and event family. Underlying
  -- messages/follows/proposals still persist; only redundant inbox rows drop.
  select exists (
    select 1
    from public.platform_notifications n
    where n.user_id = new.user_id
      and n.event_type = new.event_type
      and n.actor_id is not distinct from new.actor_id
      and n.created_at > now() - interval '30 seconds'
  ) into v_duplicate_exists;

  if v_duplicate_exists then
    return null;
  end if;

  return new;
end;
$function$;

revoke all on function public.ua_guard_notification_flood() from public, anon, authenticated;
drop trigger if exists ua_platform_notification_flood_guard on public.platform_notifications;
create trigger ua_platform_notification_flood_guard
  before insert on public.platform_notifications
  for each row execute function public.ua_guard_notification_flood();
