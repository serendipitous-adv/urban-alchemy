-- Player-facing award notifications for achievements and future awardable opportunities.
-- The shared award notification primitive keeps the presentation channel consistent.
create or replace function public.ua_notify_player_award(
  p_player_id uuid,
  p_award_type text,
  p_award_key text,
  p_title text,
  p_description text,
  p_xp_amount integer default 0,
  p_source_event text default null,
  p_payload jsonb default '{}'::jsonb
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_notification_id uuid;
begin
  if p_player_id is null or nullif(trim(p_title),'') is null then return null; end if;
  if p_award_type not in ('achievement','opportunity','milestone','other') then
    raise exception 'Unsupported award type';
  end if;
  if p_source_event is not null and exists (
    select 1 from public.platform_notifications
    where user_id = p_player_id
      and event_type = 'player_award'
      and payload->>'source_event' = p_source_event
  ) then return null; end if;
  insert into public.platform_notifications
    (user_id,module_key,event_type,title,body,href,payload)
  values (
    p_player_id,'inventory','player_award',p_title,
    coalesce(p_description,''),
    '#/inventory/Achievements',
    jsonb_build_object(
      'award_type',p_award_type,
      'award_key',p_award_key,
      'xp_amount',greatest(0,coalesce(p_xp_amount,0)),
      'source_event',p_source_event
    ) || case when jsonb_typeof(p_payload)='object' then p_payload else '{}'::jsonb end
  ) returning id into v_notification_id;
  return v_notification_id;
end;
$$;
revoke all on function public.ua_notify_player_award(uuid,text,text,text,text,integer,text,jsonb) from public, anon, authenticated;

-- Extend the internal achievement award primitive so every new achievement
-- produces a durable player-facing notification as well as its XP ledger entry.
create or replace function public.ua_award_achievement_internal(
  p_player_id uuid,
  p_achievement_key text,
  p_source_event text,
  p_occurrence integer default 1,
  p_metadata jsonb default '{}'::jsonb
) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_definition public.ua_achievement_definitions%rowtype;
  v_award_id uuid;
begin
  if p_player_id is null or p_source_event is null or trim(p_source_event) = '' then return false; end if;
  select * into v_definition from public.ua_achievement_definitions
    where achievement_key = p_achievement_key;
  if not found then return false; end if;
  insert into public.ua_player_achievements(player_id, achievement_key, occurrence, source_event, metadata)
  values(p_player_id, p_achievement_key, greatest(1, coalesce(p_occurrence,1)), p_source_event,
    case when jsonb_typeof(p_metadata) = 'object' then p_metadata else '{}'::jsonb end)
  on conflict(player_id, achievement_key, occurrence) do nothing
  returning id into v_award_id;
  if v_award_id is null then return false; end if;
  if v_definition.xp_reward > 0 then
    insert into public.ua_xp_ledger(player_id, amount, reason, achievement_key, achievement_award_id, source_event)
    values(p_player_id, v_definition.xp_reward, 'Achievement: ' || v_definition.title,
      p_achievement_key, v_award_id, 'achievement:' || v_award_id::text)
    on conflict(player_id, source_event) do nothing;
  end if;
  perform public.ua_notify_player_award(
    p_player_id,'achievement',p_achievement_key,
    'Achievement unlocked: ' || v_definition.title,
    v_definition.description,v_definition.xp_reward,
    'achievement:' || v_award_id::text,
    jsonb_build_object('achievement_award_id',v_award_id,'icon',v_definition.icon,'tier',v_definition.tier)
  );
  return true;
end;
$$;
revoke all on function public.ua_award_achievement_internal(uuid,text,text,integer,jsonb) from public, anon, authenticated;

-- Existing awards are included too, so players receive a prompt for progress
-- earned before award prompts were introduced. The source-event check makes this safe to rerun.
do $$
declare v_award record;
begin
  for v_award in
    select a.id,a.player_id,a.achievement_key,d.title,d.description,d.icon,d.tier,d.xp_reward
    from public.ua_player_achievements a
    join public.ua_achievement_definitions d using(achievement_key)
    order by a.earned_at,a.id
  loop
    perform public.ua_notify_player_award(
      v_award.player_id,'achievement',v_award.achievement_key,
      'Achievement unlocked: ' || v_award.title,
      v_award.description,v_award.xp_reward,
      'achievement:' || v_award.id::text,
      jsonb_build_object('achievement_award_id',v_award.id,'icon',v_award.icon,'tier',v_award.tier,'historical',true)
    );
  end loop;
end;
$$;
