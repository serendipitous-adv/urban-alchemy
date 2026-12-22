-- Phase 1 / S1: group membership is created by a trusted, verified-player RPC.
-- API clients may read their own groups but cannot add themselves to arbitrary groups.
drop policy if exists "Verified players can create groups" on public.group_conversations;
revoke insert, update, delete on public.group_conversations from public, anon, authenticated;
grant select on public.group_conversations to authenticated;

drop policy if exists "Creator can add initial group members" on public.group_conversation_members;
revoke insert, delete on public.group_conversation_members from public, anon, authenticated;
revoke update on public.group_conversation_members from public, anon, authenticated;
grant select on public.group_conversation_members to authenticated;
grant update (last_read_at) on public.group_conversation_members to authenticated;

-- Do not expose creator or membership probes for arbitrary user IDs.
revoke all on function public.is_group_conversation_creator(uuid,uuid) from public, anon, authenticated;
create or replace function public.is_group_conversation_member(
  target_conversation_id uuid,
  target_user_id uuid default auth.uid()
) returns boolean
language sql stable security definer
set search_path = ''
as $$
  select target_user_id = auth.uid()
    and exists (
      select 1 from public.group_conversation_members m
      where m.conversation_id = target_conversation_id
        and m.user_id = auth.uid()
    );
$$;
revoke all on function public.is_group_conversation_member(uuid,uuid) from public, anon;
grant execute on function public.is_group_conversation_member(uuid,uuid) to authenticated;

create or replace function public.ua_create_group_conversation(
  p_name text,
  p_member_ids uuid[]
) returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_creator uuid := auth.uid();
  v_group_id uuid;
  v_requested_count integer;
  v_valid_count integer;
begin
  if v_creator is null or not public.ua_is_verified_player() then
    raise exception 'A verified email-linked player account is required to create a group.';
  end if;

  if char_length(trim(coalesce(p_name, ''))) > 80 then
    raise exception 'Group names must be 80 characters or fewer.';
  end if;

  select count(*) into v_requested_count
  from (select distinct member_id
        from unnest(coalesce(p_member_ids, '{}'::uuid[])) as ids(member_id)
        where member_id is not null and member_id <> v_creator) requested;

  if v_requested_count < 1 or v_requested_count > 49 then
    raise exception 'Choose between 1 and 49 other verified players.';
  end if;

  select count(*) into v_valid_count
  from (
    select distinct member_id
    from unnest(coalesce(p_member_ids, '{}'::uuid[])) as ids(member_id)
    where member_id is not null and member_id <> v_creator
  ) requested
  join auth.users u on u.id = requested.member_id
  where u.email is not null
    and u.email_confirmed_at is not null
    and coalesce(u.is_anonymous, false) = false;

  if v_valid_count <> v_requested_count then
    raise exception 'Every group member must be a registered, verified player.';
  end if;

  insert into public.group_conversations(name, created_by)
  values (coalesce(nullif(trim(p_name), ''), 'New group'), v_creator)
  returning id into v_group_id;

  insert into public.group_conversation_members(conversation_id, user_id, role)
  values (v_group_id, v_creator, 'owner');

  insert into public.group_conversation_members(conversation_id, user_id, role)
  select v_group_id, member_id, 'member'
  from (
    select distinct member_id
    from unnest(coalesce(p_member_ids, '{}'::uuid[])) as ids(member_id)
    where member_id is not null and member_id <> v_creator
  ) requested;

  return v_group_id;
end;
$function$;

revoke all on function public.ua_create_group_conversation(text,uuid[]) from public, anon;
grant execute on function public.ua_create_group_conversation(text,uuid[]) to authenticated;

drop policy if exists "Members can send group messages" on public.group_messages;
create policy "Members can send group messages" on public.group_messages
  for insert to authenticated
  with check (
    sender_id = auth.uid()
    and public.ua_is_verified_player()
    and public.is_group_conversation_member(conversation_id)
  );
