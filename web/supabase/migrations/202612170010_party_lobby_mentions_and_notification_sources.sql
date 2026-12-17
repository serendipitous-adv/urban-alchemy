-- Central Quest Party Lobby chat stays quiet unless a player is explicitly mentioned.
-- Handles are resolved against canonical profile handles; duplicate tags create one notification.
create or replace function public.ua_notify_party_lobby_mentions()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_match text[];
  v_sender_name text;
  v_quest_title text;
  v_recipient record;
begin
  select coalesce(nullif(trim(display_name), ''), 'A player')
    into v_sender_name
  from public.profiles
  where id = new.sender_id;

  select title into v_quest_title
  from public.ua_quest_pages
  where id = new.quest_id and status = 'published';

  if v_quest_title is null then
    return new;
  end if;

  -- The leading boundary prevents email addresses and embedded strings from
  -- being interpreted as mentions. Resolve exact handles case-insensitively.
  for v_match in
    select distinct matches.match
    from regexp_matches(
      new.body,
      '(^|[^A-Za-z0-9._%+-])@([A-Za-z0-9_]{2,30})',
      'g'
    ) as matches(match)
  loop
    select p.id, p.handle
      into v_recipient
    from public.profiles p
    where lower(p.handle) = lower(v_match[2])
      and p.id <> new.sender_id
    limit 1;

    if found then
      insert into public.platform_notifications (
        user_id, actor_id, module_key, event_type, title, body, href, payload
      ) values (
        v_recipient.id,
        new.sender_id,
        'quests',
        'party_lobby_mention',
        coalesce(v_sender_name, 'A player') || ' mentioned you in a Party Lobby',
        coalesce(v_sender_name, 'A player') || ': ' || new.body,
        '#/quests/Explore',
        jsonb_build_object(
          'quest_id', new.quest_id,
          'quest_title', v_quest_title,
          'message_id', new.id,
          'sender_id', new.sender_id,
          'mentioned_handle', v_recipient.handle,
          'source', 'party_lobby_chat'
        )
      );
    end if;
  end loop;

  return new;
end;
$function$;

drop trigger if exists ua_party_lobby_mentions_notification
  on public.ua_quest_party_messages;

create trigger ua_party_lobby_mentions_notification
  after insert on public.ua_quest_party_messages
  for each row
  when (new.room_id is null)
  execute function public.ua_notify_party_lobby_mentions();

revoke all on function public.ua_notify_party_lobby_mentions()
  from public, anon, authenticated;
