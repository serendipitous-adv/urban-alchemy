-- Every newly created Quest page receives a built-in mini-game side quest.
-- It is immediately available (approved), optional to pursue, and owned by the
-- Quest creator. Existing Quest pages are intentionally left unchanged.
create or replace function public.ua_add_default_minigame_sidequest()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_name text := 'Create a mini-game for this quest';
  v_description text := 'Design and build a playable mini-game inspired by this Quest. Share it so other players can play using their Urban Alchemy avatars.';
begin
  insert into public.ua_quest_sidequest_suggestions (
    quest_id,
    submitted_by,
    body,
    name,
    description,
    status,
    reviewed_by,
    reviewed_at
  ) values (
    new.id,
    new.creator_id,
    v_description,
    v_name,
    v_description,
    'approved',
    new.creator_id,
    now()
  );

  return new;
end;
$function$;

drop trigger if exists ua_quest_pages_default_minigame_sidequest on public.ua_quest_pages;
create trigger ua_quest_pages_default_minigame_sidequest
  after insert on public.ua_quest_pages
  for each row
  execute function public.ua_add_default_minigame_sidequest();

revoke all on function public.ua_add_default_minigame_sidequest() from public, anon, authenticated;

-- System-provided defaults are not player-authored proposals and must not
-- generate side-quest XP/achievement events.
create or replace function public.ua_progress_sidequest_events()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
begin
  if new.name = 'Create a mini-game for this quest' then
    return new;
  end if;

  if tg_op = 'INSERT' then
    perform public.ua_record_player_progress_event(
      new.submitted_by,
      'sidequest.first_proposed',
      'sidequest-proposed:' || new.id::text,
      '{}'::jsonb
    );
  elsif old.status = 'pending' and new.status = 'approved' then
    perform public.ua_record_player_progress_event(
      new.submitted_by,
      'sidequest.first_accepted',
      'sidequest-accepted:' || new.id::text,
      '{}'::jsonb
    );
    perform public.ua_record_player_progress_event(
      new.submitted_by,
      'sidequest.first_created',
      'sidequest-created:' || new.id::text,
      '{}'::jsonb
    );
  end if;

  return new;
end;
$function$;

revoke all on function public.ua_progress_sidequest_events() from public, anon, authenticated;
