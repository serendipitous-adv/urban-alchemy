-- Phase 1 / C1: make side-quest review a creator-only, verified-player operation.
-- Status transitions are possible only through the locked, narrowly scoped RPC.
revoke all privileges on table public.ua_quest_sidequest_suggestions from public, anon, authenticated;
grant select, insert on table public.ua_quest_sidequest_suggestions to authenticated;

create or replace function public.ua_review_quest_sidequest(
  p_suggestion_id uuid,
  p_decision text
) returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_creator uuid;
  v_status text;
begin
  if auth.uid() is null or not public.ua_is_verified_player() then
    raise exception 'A verified email-linked player account is required to review side quests.';
  end if;

  if p_decision not in ('approved','rejected') then
    raise exception 'Choose approve or reject.';
  end if;

  -- Lock the suggestion while authorizing and applying the transition so two
  -- concurrent requests cannot both act on a stale pending state.
  select q.creator_id, s.status
    into v_creator, v_status
  from public.ua_quest_sidequest_suggestions s
  join public.ua_quest_pages q on q.id = s.quest_id
  where s.id = p_suggestion_id
  for update of s;

  if not found or v_status <> 'pending' then
    raise exception 'This side-quest suggestion is no longer pending.';
  end if;

  if v_creator is distinct from auth.uid() then
    raise exception 'Only the owning Quest creator can review this suggestion.';
  end if;

  update public.ua_quest_sidequest_suggestions
  set status = p_decision,
      reviewed_by = auth.uid(),
      reviewed_at = now()
  where id = p_suggestion_id
    and status = 'pending';

  if not found then
    raise exception 'This side-quest suggestion has already been reviewed.';
  end if;
end;
$function$;

revoke all on function public.ua_review_quest_sidequest(uuid,text) from public, anon;
grant execute on function public.ua_review_quest_sidequest(uuid,text) to authenticated;

-- Editing an approved side quest is also a publication operation. Keep it behind
-- the same verified creator boundary rather than leaving a SECURITY DEFINER bypass.
create or replace function public.ua_update_quest_sidequest(
  p_suggestion_id uuid,
  p_name text,
  p_description text
) returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_creator uuid;
begin
  if auth.uid() is null or not public.ua_is_verified_player() then
    raise exception 'A verified email-linked player account is required to edit a published side quest.';
  end if;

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

  if v_creator is distinct from auth.uid() then
    raise exception 'Only the owning Quest creator can edit an accepted side quest.';
  end if;

  update public.ua_quest_sidequest_suggestions
  set name = trim(p_name),
      description = trim(p_description),
      body = trim(p_description)
  where id = p_suggestion_id and status = 'approved';
end;
$function$;

revoke all on function public.ua_update_quest_sidequest(uuid,text,text) from public, anon;
grant execute on function public.ua_update_quest_sidequest(uuid,text,text) to authenticated;
