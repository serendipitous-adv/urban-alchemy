-- Group conversations are first-class alongside existing one-to-one messages.
create table if not exists public.group_conversations (
  id uuid primary key default gen_random_uuid(),
  name text not null default '',
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.group_conversation_members (
  conversation_id uuid not null references public.group_conversations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner','member')),
  joined_at timestamptz not null default now(),
  last_read_at timestamptz,
  primary key (conversation_id,user_id)
);
create table if not exists public.group_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.group_conversations(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index if not exists group_messages_conversation_created_idx
  on public.group_messages(conversation_id, created_at desc);
create index if not exists group_members_user_idx
  on public.group_conversation_members(user_id, conversation_id);
alter table public.group_conversations enable row level security;
alter table public.group_conversation_members enable row level security;
alter table public.group_messages enable row level security;
drop policy if exists "Group members can view conversations" on public.group_conversations;
create policy "Group members can view conversations" on public.group_conversations for select
  using (exists (select 1 from public.group_conversation_members m where m.conversation_id=id and m.user_id=auth.uid()));
drop policy if exists "Verified players can create groups" on public.group_conversations;
create policy "Verified players can create groups" on public.group_conversations for insert
  with check (created_by=auth.uid() and coalesce((auth.jwt()->>'email_verified')::boolean,false));
create or replace function public.is_group_conversation_creator(target_conversation_id uuid, target_user_id uuid default auth.uid())
returns boolean language sql stable security definer set search_path=public as $$
  select exists (select 1 from public.group_conversations c where c.id=target_conversation_id and c.created_by=target_user_id);
$$;
revoke all on function public.is_group_conversation_creator(uuid,uuid) from public;
grant execute on function public.is_group_conversation_creator(uuid,uuid) to authenticated;

create or replace function public.is_group_conversation_member(target_conversation_id uuid, target_user_id uuid default auth.uid())
returns boolean language sql stable security definer set search_path=public as $$
  select exists (
    select 1 from public.group_conversation_members m
    where m.conversation_id=target_conversation_id and m.user_id=target_user_id
  );
$$;
revoke all on function public.is_group_conversation_member(uuid,uuid) from public;
grant execute on function public.is_group_conversation_member(uuid,uuid) to authenticated;
drop policy if exists "Members can view group membership" on public.group_conversation_members;
create policy "Members can view group membership" on public.group_conversation_members for select
  using (public.is_group_conversation_member(conversation_id));

drop policy if exists "Creator can add initial group members" on public.group_conversation_members;
create policy "Creator can add initial group members" on public.group_conversation_members for insert
  with check (
    user_id=auth.uid()
    or public.is_group_conversation_creator(conversation_id)
  );
drop policy if exists "Members can update own read state" on public.group_conversation_members;
create policy "Members can update own read state" on public.group_conversation_members for update
  using (user_id=auth.uid()) with check (user_id=auth.uid());
drop policy if exists "Members can read group messages" on public.group_messages;
create policy "Members can read group messages" on public.group_messages for select
  using (public.is_group_conversation_member(conversation_id));
drop policy if exists "Members can send group messages" on public.group_messages;
create policy "Members can send group messages" on public.group_messages for insert
  with check (sender_id=auth.uid() and public.is_group_conversation_member(conversation_id));
-- Keep conversation ordering current without exposing message contents in a separate log.
create or replace function public.touch_group_conversation()
returns trigger language plpgsql security definer set search_path=public as $$$
begin
  update public.group_conversations set updated_at=new.created_at where id=new.conversation_id;
  return new;
end; $$;
drop trigger if exists group_message_touch_conversation on public.group_messages;
create trigger group_message_touch_conversation after insert on public.group_messages
for each row execute function public.touch_group_conversation();

-- Group messages appear in the shared notification inbox for every other member.
create or replace function public.ua_notify_group_message()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$$
declare
  v_group_name text;
  v_sender_name text;
begin
  select coalesce(nullif(trim(name),''),'Group conversation') into v_group_name
  from public.group_conversations where id=new.conversation_id;
  select coalesce(nullif(trim(display_name),''),'A player') into v_sender_name
  from public.profiles where id=new.sender_id;
  insert into public.platform_notifications
    (user_id,actor_id,module_key,event_type,title,body,href,payload)
  select m.user_id,new.sender_id,'communications','group_message',
    v_sender_name || ' in ' || v_group_name,left(new.body,180),
    '/?module=communications&tab=Messages',
    jsonb_build_object('conversation_id',new.conversation_id,'message_id',new.id,'sender_id',new.sender_id)
  from public.group_conversation_members m
  where m.conversation_id=new.conversation_id and m.user_id<>new.sender_id;
  return new;
end; $$;
revoke all on function public.ua_notify_group_message() from public,anon,authenticated;
drop trigger if exists group_messages_notify_members on public.group_messages;
create trigger group_messages_notify_members after insert on public.group_messages
for each row execute function public.ua_notify_group_message();

-- Enable Postgres Changes delivery for open group-chat views.
do $ua_group_realtime$
begin
  if exists (select 1 from pg_publication where pubname='supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='group_messages') then
    alter publication supabase_realtime add table public.group_messages;
  end if;
end
$ua_group_realtime$;
