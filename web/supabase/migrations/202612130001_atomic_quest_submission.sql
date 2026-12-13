-- Atomically publish a quest and its immutable version snapshot.
-- The caller must be an email-linked player; guest identities must be secured first.

create or replace function public.ua_publish_quest_v1(
  p_quest_id uuid,
  p_title text,
  p_description text,
  p_quest_type text,
  p_participation_config jsonb,
  p_location_config jsonb,
  p_definition jsonb,
  p_tags text[] default '{}'
)
returns uuid
language plpgsql
security invoker
set search_path = public, auth
as $$
declare
  v_user_id uuid := auth.uid();
  v_published_at timestamptz := now();
  v_participant_count integer;
begin
  if v_user_id is null then
    raise exception 'Sign in before submitting a quest.';
  end if;

  if nullif(auth.jwt() ->> 'email', '') is null then
    raise exception 'Link a verified email to your player identity before submitting a quest.';
  end if;

  if p_quest_id is null then
    raise exception 'A quest ID is required.';
  end if;

  if length(trim(coalesce(p_title, ''))) < 2 or length(trim(coalesce(p_title, ''))) > 120 then
    raise exception 'Quest titles must be between 2 and 120 characters.';
  end if;

  if coalesce(p_quest_type, '') not in ('side_quest', 'quest') then
    raise exception 'Unknown quest type.';
  end if;

  if jsonb_typeof(p_participation_config) is distinct from 'object'
    or jsonb_typeof(p_location_config) is distinct from 'object'
    or jsonb_typeof(p_definition) is distinct from 'object' then
    raise exception 'Quest submission data is incomplete.';
  end if;

  if coalesce(p_participation_config ->> 'mode', '') not in ('solo', 'group', 'team', 'either', 'unresolved') then
    raise exception 'Unknown participation mode.';
  end if;

  if coalesce(p_location_config ->> 'scope', '') not in ('anywhere', 'online', 'place', 'route', 'area', 'unresolved') then
    raise exception 'Unknown location scope.';
  end if;

  if p_definition ->> 'schemaVersion' is distinct from '1.0.0'
    or p_definition ->> 'questId' is distinct from p_quest_id::text
    or p_definition ->> 'version' is distinct from '1'
    or p_definition ->> 'createdBy' is distinct from v_user_id::text
    or p_definition ->> 'title' is distinct from trim(p_title)
    or nullif(p_definition ->> 'createdAt', '') is null then
    raise exception 'The published quest definition does not match this submission.';
  end if;

  if jsonb_typeof(p_definition -> 'semantic') is distinct from 'object' then
    raise exception 'A quest needs a valid semantic model.';
  end if;

  if p_definition -> 'semantic' ->> 'schemaVersion' is distinct from '1.0.0' then
    raise exception 'The semantic model version is not supported.';
  end if;

  if jsonb_typeof(p_definition -> 'composition') is distinct from 'array' then
    raise exception 'A quest needs a valid composition.';
  end if;

  if jsonb_array_length(p_definition -> 'composition') = 0 then
    raise exception 'A quest needs at least one activity.';
  end if;

  perform (p_definition ->> 'createdAt')::timestamptz;

  v_participant_count := greatest(
    1,
    coalesce(nullif(p_participation_config ->> 'minimum', '')::integer, 1)
  );

  insert into public.quests (
    id, creator_id, title, description, quest_type, participant_count,
    participation_config, location_config, status, tags, discovery_metadata
  ) values (
    p_quest_id, v_user_id, trim(p_title), coalesce(p_description, ''),
    p_quest_type, v_participant_count, p_participation_config, p_location_config,
    'published', coalesce(p_tags, '{}'),
    jsonb_build_object('definition_schema', '1.0.0')
  );

  insert into public.quest_versions (
    quest_id, version, definition, created_by, published_at
  ) values (
    p_quest_id, 1, p_definition, v_user_id, v_published_at
  );

  return p_quest_id;
end;
$$;

revoke all on function public.ua_publish_quest_v1(uuid, text, text, text, jsonb, jsonb, jsonb, text[]) from public, anon;
grant execute on function public.ua_publish_quest_v1(uuid, text, text, text, jsonb, jsonb, jsonb, text[]) to authenticated;
