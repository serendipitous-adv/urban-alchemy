-- Phase 1 / S7: private group typing-presence channels authorize only
-- authenticated members of the group named by the channel topic.
alter table realtime.messages enable row level security;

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
