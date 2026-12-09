-- Route player-follow activity into the existing platform notification inbox.
-- This is a module integration, not a second notification system.

create or replace function public.ua_notify_player_followed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $ua_notify_player_followed$
declare
  v_actor_name text;
begin
  -- The table constraint already prevents self-follows; keep the trigger defensive.
  if new.follower_id = new.followed_id then
    return new;
  end if;

  select coalesce(
    nullif(trim(p.display_name), ''),
    nullif(trim(p.handle), ''),
    'A player'
  )
  into v_actor_name
  from public.profiles p
  where p.id = new.follower_id;

  insert into public.platform_notifications (
    user_id,
    actor_id,
    module_key,
    event_type,
    title,
    body,
    href,
    payload
  )
  values (
    new.followed_id,
    new.follower_id,
    'player',
    'player_followed',
    'You have a new follower',
    coalesce(v_actor_name, 'A player') || ' started following you.',
    null,
    jsonb_build_object('follower_id', new.follower_id)
  );

  return new;
end;
$ua_notify_player_followed$;

revoke all on function public.ua_notify_player_followed() from public;
revoke all on function public.ua_notify_player_followed() from anon;
revoke all on function public.ua_notify_player_followed() from authenticated;

drop trigger if exists player_follows_notify_followed on public.player_follows;
create trigger player_follows_notify_followed
after insert on public.player_follows
for each row
execute function public.ua_notify_player_followed();
