-- Lightweight public chat attached to each public Quest party lobby.
create table if not exists public.ua_quest_party_messages (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.ua_quest_party_rooms(id) on delete cascade,
  quest_id uuid not null references public.ua_quest_pages(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(trim(body)) between 1 and 500),
  created_at timestamptz not null default now()
);

create index if not exists ua_quest_party_messages_room_created
  on public.ua_quest_party_messages(room_id, created_at desc);

alter table public.ua_quest_party_messages enable row level security;

drop policy if exists "Players can read public party lobby chat"
  on public.ua_quest_party_messages;

create policy "Players can read public party lobby chat"
  on public.ua_quest_party_messages
  for select to authenticated
  using (
    exists (
      select 1
      from public.ua_quest_party_rooms r
      where r.id = ua_quest_party_messages.room_id
        and r.quest_id = ua_quest_party_messages.quest_id
        and r.visibility = 'public'
        and r.status in ('waiting', 'started')
    )
  );

drop policy if exists "Players can post in public party lobby chat"
  on public.ua_quest_party_messages;

create policy "Players can post in public party lobby chat"
  on public.ua_quest_party_messages
  for insert to authenticated
  with check (
    sender_id = auth.uid()
    and char_length(trim(body)) between 1 and 500
    and exists (
      select 1
      from public.ua_quest_party_rooms r
      where r.id = ua_quest_party_messages.room_id
        and r.quest_id = ua_quest_party_messages.quest_id
        and r.visibility = 'public'
        and r.status in ('waiting', 'started')
    )
  );

grant select, insert
  on public.ua_quest_party_messages
  to authenticated;

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'ua_quest_party_messages'
  ) then
    alter publication supabase_realtime
      add table public.ua_quest_party_messages;
  end if;
end $$;
