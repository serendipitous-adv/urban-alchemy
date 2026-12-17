-- Give community side-quest proposals a distinct name and description.
alter table public.ua_quest_sidequest_suggestions
  add column if not exists name text,
  add column if not exists description text;

-- Preserve existing proposals while presenting them in the new two-field format.
update public.ua_quest_sidequest_suggestions
set name = coalesce(nullif(trim(name), ''), left(trim(body), 100)),
    description = coalesce(nullif(trim(description), ''), trim(body))
where name is null or description is null;

alter table public.ua_quest_sidequest_suggestions
  alter column name set not null,
  alter column description set not null;

alter table public.ua_quest_sidequest_suggestions
  drop constraint if exists ua_quest_sidequest_name_length,
  add constraint ua_quest_sidequest_name_length check (char_length(trim(name)) between 2 and 100),
  drop constraint if exists ua_quest_sidequest_description_length,
  add constraint ua_quest_sidequest_description_length check (char_length(trim(description)) between 5 and 1200);

-- Only the owning Quest creator can edit an already-approved side quest.
-- Edits are exposed through this narrow RPC; direct table updates remain unavailable.
create or replace function public.ua_update_quest_sidequest(
  p_suggestion_id uuid,
  p_name text,
  p_description text
) returns void
language plpgsql security definer set search_path = public, auth as $function$
declare
  v_creator uuid;
begin
  if char_length(trim(coalesce(p_name, ''))) not between 2 and 100 then
    raise exception 'Side quest names must be between 2 and 100 characters.';
  end if;
  if char_length(trim(coalesce(p_description, ''))) not between 5 and 1200 then
    raise exception 'Side quest descriptions must be between 5 and 1200 characters.';
  end if;

  select q.creator_id into v_creator
  from public.ua_quest_sidequest_suggestions s
  join public.ua_quest_pages q on q.id = s.quest_id
  where s.id = p_suggestion_id and s.status = 'approved';

  if v_creator is null or v_creator <> auth.uid() then
    raise exception 'Only the Quest creator can edit an accepted side quest.';
  end if;

  update public.ua_quest_sidequest_suggestions
  set name = trim(p_name), description = trim(p_description), body = trim(p_description)
  where id = p_suggestion_id and status = 'approved';
end;
$function$;

revoke all on function public.ua_update_quest_sidequest(uuid,text,text) from public, anon;
grant execute on function public.ua_update_quest_sidequest(uuid,text,text) to authenticated;
