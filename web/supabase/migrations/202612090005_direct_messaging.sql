-- Lightweight one-to-one player messaging, integrated with the shared notification inbox.
create table if not exists public.direct_messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references auth.users(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(trim(body)) between 1 and 4000),
  created_at timestamptz not null default now(),
  read_at timestamptz,
  constraint direct_messages_distinct_players check (sender_id <> recipient_id)
);
create index if not exists direct_messages_sender_created_idx on public.direct_messages(sender_id, created_at desc);
create index if not exists direct_messages_recipient_created_idx on public.direct_messages(recipient_id, created_at desc);
alter table public.direct_messages enable row level security;
drop policy if exists "Players can read their direct messages" on public.direct_messages;
create policy "Players can read their direct messages" on public.direct_messages
  for select to authenticated using (auth.uid() = sender_id or auth.uid() = recipient_id);
drop policy if exists "Verified players can send direct messages" on public.direct_messages;
create policy "Verified players can send direct messages" on public.direct_messages
  for insert to authenticated with check (
    auth.uid() = sender_id
    and public.ua_is_verified_player()
    and recipient_id <> auth.uid()
  );
drop policy if exists "Recipients can mark direct messages read" on public.direct_messages;
create policy "Recipients can mark direct messages read" on public.direct_messages
  for update to authenticated using (auth.uid() = recipient_id)
  with check (auth.uid() = recipient_id);
revoke update on public.direct_messages from anon, authenticated;
grant update (read_at) on public.direct_messages to authenticated;

create or replace function public.ua_notify_direct_message()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_sender_name text;
begin
  select coalesce(nullif(trim(display_name), ''), 'A player')
    into v_sender_name
  from public.profiles where id = new.sender_id;

  insert into public.platform_notifications
    (user_id, actor_id, module_key, event_type, title, body, href, payload)
  values
    (new.recipient_id, new.sender_id, 'communications', 'direct_message',
     'New message from ' || coalesce(v_sender_name, 'A player'),
     left(new.body, 180), '/?module=communications&tab=Messages',
     jsonb_build_object('message_id', new.id, 'sender_id', new.sender_id));

  return new;
end;
$$;
revoke all on function public.ua_notify_direct_message() from public, anon, authenticated;
drop trigger if exists direct_messages_notify_recipient on public.direct_messages;
create trigger direct_messages_notify_recipient
  after insert on public.direct_messages
  for each row execute function public.ua_notify_direct_message();

-- Realtime keeps open message views current without polling.
do $ua_realtime$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public' and tablename = 'direct_messages'
     ) then
    alter publication supabase_realtime add table public.direct_messages;
  end if;
end;
$ua_realtime$;
