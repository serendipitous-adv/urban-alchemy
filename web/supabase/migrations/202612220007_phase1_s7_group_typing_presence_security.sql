-- Supabase owns this system table; assert that its built-in RLS protection is
-- active instead of attempting to alter the Realtime-managed table.
do $realtime_rls_check$
begin
  if not coalesce((
    select c.relrowsecurity
    from pg_catalog.pg_class c
    where c.oid = pg_catalog.to_regclass('realtime.messages')
  ), false) then
    raise exception 'Realtime message RLS must be enabled before securing typing presence.';
  end if;
end;
$realtime_rls_check$;

-- Phase 1 / S7: private group typing-presence channels authorize only
-- authenticated members of the group named by the channel topic.

drop policy if exists "Group members can read typing presence" on realtime.messages;
create policy "Group members can read typing presence"
  on realtime.messages for select to authenticated
  using (
    extension = 'presence'
    and case
      when realtime.topic() ~ '^group-typing:[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
      then public.is_group_conversation_member(substring(realtime.topic() from 14)::uuid)
      else false
    end
  );

drop policy if exists "Group members can publish typing presence" on realtime.messages;
create policy "Group members can publish typing presence"
  on realtime.messages for insert to authenticated
  with check (
    extension = 'presence'
    and case
      when realtime.topic() ~ '^group-typing:[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
      then public.is_group_conversation_member(substring(realtime.topic() from 14)::uuid)
      else false
    end
  );
