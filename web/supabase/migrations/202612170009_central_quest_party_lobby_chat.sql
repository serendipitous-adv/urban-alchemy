-- Replace per-party chat recipients with one shared Quest party lobby conversation.
alter table public.ua_quest_party_messages
  alter column room_id drop not null;

drop policy if exists "Players can read public party lobby chat"
  on public.ua_quest_party_messages;

create policy "Players can read central Quest party lobby chat"
  on public.ua_quest_party_messages
  for select to authenticated
  using (
    room_id is null
    and exists (
      select 1
      from public.ua_quest_pages q
      where q.id = ua_quest_party_messages.quest_id
        and q.status = 'published'
    )
  );

drop policy if exists "Players can post in public party lobby chat"
  on public.ua_quest_party_messages;

create policy "Players can post in central Quest party lobby chat"
  on public.ua_quest_party_messages
  for insert to authenticated
  with check (
    room_id is null
    and sender_id = auth.uid()
    and char_length(trim(body)) between 1 and 500
    and exists (
      select 1
      from public.ua_quest_pages q
      where q.id = ua_quest_party_messages.quest_id
        and q.status = 'published'
    )
  );

create index if not exists ua_quest_party_messages_quest_lobby_created
  on public.ua_quest_party_messages(quest_id, created_at desc)
  where room_id is null;

grant select, insert
  on public.ua_quest_party_messages
  to authenticated;
