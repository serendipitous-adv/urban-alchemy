-- Quest party matchmaking: one persistent auto-start room per published Quest,
-- plus host-created rooms with open, approval, or invite-code admission.
create table if not exists public.ua_quest_party_rooms (
  id uuid primary key default gen_random_uuid(),
  quest_id uuid not null references public.ua_quest_pages(id) on delete cascade,
  host_id uuid references auth.users(id) on delete set null,
  room_type text not null check (room_type in ('auto','custom')),
  name text not null check (char_length(trim(name)) between 2 and 80),
  visibility text not null default 'public' check (visibility in ('public','private')),
  admission text not null default 'open' check (admission in ('open','approval','invite')),
  invite_code text unique,
  capacity integer not null default 3 check (capacity = 3),
  status text not null default 'waiting' check (status in ('waiting','started','closed')),
  created_at timestamptz not null default now(),
  started_at timestamptz,
  constraint ua_party_auto_rules check (
    (room_type = 'auto' and host_id is null and visibility = 'public' and admission = 'open')
    or room_type = 'custom'
  ),
  constraint ua_party_invite_rules check (
    (visibility = 'private' and admission = 'invite' and invite_code is not null)
    or (visibility = 'public' and admission in ('open','approval') and invite_code is null)
    or room_type = 'auto'
  )
);
drop index if exists public.ua_quest_party_one_auto_room;
create unique index if not exists ua_quest_party_one_waiting_auto_room
  on public.ua_quest_party_rooms(quest_id) where room_type = 'auto' and status = 'waiting';
create index if not exists ua_quest_party_rooms_public
  on public.ua_quest_party_rooms(quest_id, status, created_at)
  where visibility = 'public';

create table if not exists public.ua_quest_party_members (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.ua_quest_party_rooms(id) on delete cascade,
  player_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'accepted' check (status in ('pending','accepted','declined','left')),
  requested_at timestamptz not null default now(),
  decided_at timestamptz,
  unique(room_id, player_id)
);
create index if not exists ua_quest_party_members_room
  on public.ua_quest_party_members(room_id, status);
create index if not exists ua_quest_party_members_player
  on public.ua_quest_party_members(player_id, status);

create or replace function public.ua_is_quest_party_member(p_room_id uuid, p_player_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.ua_quest_party_members
    where room_id=p_room_id and player_id=p_player_id and status in ('accepted','pending'));
$$;
revoke all on function public.ua_is_quest_party_member(uuid,uuid) from public, anon;
grant execute on function public.ua_is_quest_party_member(uuid,uuid) to authenticated;

alter table public.ua_quest_party_rooms enable row level security;
alter table public.ua_quest_party_members enable row level security;
drop policy if exists "Players can discover public Quest rooms" on public.ua_quest_party_rooms;
create policy "Players can discover public Quest rooms" on public.ua_quest_party_rooms
  for select to authenticated using (
    visibility = 'public'
    or host_id = auth.uid()
    or public.ua_is_quest_party_member(id, auth.uid())
  );
drop policy if exists "Players can see relevant Quest room membership" on public.ua_quest_party_members;
create policy "Players can see relevant Quest room membership" on public.ua_quest_party_members
  for select to authenticated using (
    player_id = auth.uid()
    or exists (select 1 from public.ua_quest_party_rooms r where r.id = room_id and r.host_id = auth.uid())
    or exists (select 1 from public.ua_quest_party_rooms r where r.id = room_id and r.visibility = 'public')
  );
grant select on public.ua_quest_party_rooms, public.ua_quest_party_members to authenticated;

create or replace function public.ua_ensure_quest_auto_room(p_quest_id uuid)
returns uuid language plpgsql security definer set search_path = public, auth as $$
declare v_room_id uuid;
begin
  insert into public.ua_quest_party_rooms(quest_id, room_type, name, visibility, admission, capacity)
  select q.id, 'auto', 'Auto Start Room', 'public', 'open', 3
  from public.ua_quest_pages q where q.id = p_quest_id and q.status = 'published'
  on conflict (quest_id) where room_type = 'auto' and status = 'waiting' do nothing;
  select id into v_room_id from public.ua_quest_party_rooms
    where quest_id = p_quest_id and room_type = 'auto' and status = 'waiting';
  return v_room_id;
end; $$;

create or replace function public.ua_quest_party_page_trigger()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'published' then perform public.ua_ensure_quest_auto_room(new.id); end if;
  return new;
end; $$;
drop trigger if exists ua_quest_party_auto_room on public.ua_quest_pages;
create trigger ua_quest_party_auto_room after insert or update of status on public.ua_quest_pages
for each row execute function public.ua_quest_party_page_trigger();

insert into public.ua_quest_party_rooms(quest_id, room_type, name, visibility, admission, capacity)
select id, 'auto', 'Auto Start Room', 'public', 'open', 3
from public.ua_quest_pages where status = 'published'
on conflict (quest_id) where room_type = 'auto' and status = 'waiting' do nothing;


-- As soon as an automatic room fills and becomes a session, replenish the queue.
create or replace function public.ua_quest_party_replenish_auto_room()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.room_type = 'auto' and old.status = 'waiting' and new.status = 'started' then
    insert into public.ua_quest_party_rooms(quest_id, room_type, name, visibility, admission, capacity)
    values(new.quest_id, 'auto', 'Auto Start Room', 'public', 'open', 3)
    on conflict (quest_id) where room_type = 'auto' and status = 'waiting' do nothing;
  end if;
  return new;
end; $$;
drop trigger if exists ua_quest_party_replenish on public.ua_quest_party_rooms;
create trigger ua_quest_party_replenish after update of status on public.ua_quest_party_rooms
for each row execute function public.ua_quest_party_replenish_auto_room();

create or replace function public.ua_quest_party_create(p_quest_id uuid, p_name text, p_visibility text, p_admission text)
returns uuid language plpgsql security definer set search_path = public, auth as $$
declare v_room_id uuid; v_code text;
begin
  if auth.uid() is null then raise exception 'Sign in to create a room.'; end if;
  if not exists(select 1 from public.ua_quest_pages where id=p_quest_id and status='published') then raise exception 'This Quest is not available.'; end if;
  if char_length(trim(coalesce(p_name,''))) not between 2 and 80 then raise exception 'Room name must be 2–80 characters.'; end if;
  if p_visibility not in ('public','private') then raise exception 'Choose public or private visibility.'; end if;
  if (p_visibility='private' and p_admission<>'invite') or (p_visibility='public' and p_admission not in ('open','approval')) then raise exception 'Choose a valid admission setting.'; end if;
  if exists(select 1 from public.ua_quest_party_members m join public.ua_quest_party_rooms r on r.id=m.room_id where m.player_id=auth.uid() and r.quest_id=p_quest_id and m.status in ('accepted','pending') and r.status='waiting') then raise exception 'Leave your current room for this Quest before creating another.'; end if;
  if p_visibility='private' then v_code := upper(substr(encode(gen_random_bytes(8),'hex'),1,10)); end if;
  insert into public.ua_quest_party_rooms(quest_id,host_id,room_type,name,visibility,admission,invite_code,capacity)
  values(p_quest_id,auth.uid(),'custom',trim(p_name),p_visibility,p_admission,v_code,3) returning id into v_room_id;
  insert into public.ua_quest_party_members(room_id,player_id,status) values(v_room_id,auth.uid(),'accepted');
  return v_room_id;
end; $$;

create or replace function public.ua_quest_party_join(p_room_id uuid, p_invite_code text default null)
returns text language plpgsql security definer set search_path = public, auth as $$
declare r public.ua_quest_party_rooms%rowtype; v_count integer; v_status text;
begin
  if auth.uid() is null then raise exception 'Sign in to join a room.'; end if;
  select * into r from public.ua_quest_party_rooms where id=p_room_id for update;
  if not found or r.status<>'waiting' then raise exception 'This room is no longer accepting players.'; end if;
  if r.visibility='private' and (p_invite_code is null or upper(trim(p_invite_code))<>r.invite_code) then raise exception 'A valid room invitation code is required.'; end if;
  if exists(select 1 from public.ua_quest_party_members m join public.ua_quest_party_rooms other on other.id=m.room_id where m.player_id=auth.uid() and other.quest_id=r.quest_id and other.id<>r.id and m.status in ('accepted','pending') and other.status='waiting') then raise exception 'You already have an active room for this Quest. Leave it first.'; end if;
  select count(*) into v_count from public.ua_quest_party_members where room_id=r.id and status='accepted';
  if exists(select 1 from public.ua_quest_party_members where room_id=r.id and player_id=auth.uid() and status in ('accepted','pending')) then raise exception 'You are already in this room or have a request pending.'; end if;
  if v_count>=r.capacity then raise exception 'This room is full.'; end if;
  v_status := case when r.room_type='auto' or r.admission='open' or r.visibility='private' then 'accepted' else 'pending' end;
  insert into public.ua_quest_party_members(room_id,player_id,status) values(r.id,auth.uid(),v_status)
  on conflict(room_id,player_id) do update set status=excluded.status, requested_at=now(), decided_at=null;
  select count(*) into v_count from public.ua_quest_party_members where room_id=r.id and status='accepted';
  if r.room_type='auto' and v_count>=r.capacity then update public.ua_quest_party_rooms set status='started',started_at=now() where id=r.id; end if;
  return v_status;
end; $$;

create or replace function public.ua_quest_party_decide(p_membership_id uuid, p_decision text)
returns void language plpgsql security definer set search_path = public, auth as $$
declare m public.ua_quest_party_members%rowtype; r public.ua_quest_party_rooms%rowtype; v_count integer;
begin
  if p_decision not in ('accepted','declined') then raise exception 'Choose accept or decline.'; end if;
  select * into m from public.ua_quest_party_members where id=p_membership_id and status='pending' for update;
  if not found then raise exception 'This request is no longer pending.'; end if;
  select * into r from public.ua_quest_party_rooms where id=m.room_id for update;
  if r.host_id<>auth.uid() then raise exception 'Only the room host can review requests.'; end if;
  if r.status<>'waiting' then raise exception 'This room is no longer accepting requests.'; end if;
  select count(*) into v_count from public.ua_quest_party_members where room_id=r.id and status='accepted';
  if p_decision='accepted' and v_count>=r.capacity then raise exception 'This room is full.'; end if;
  update public.ua_quest_party_members set status=p_decision,decided_at=now() where id=m.id;
end; $$;

create or replace function public.ua_quest_party_start(p_room_id uuid)
returns void language plpgsql security definer set search_path = public, auth as $$
begin
  update public.ua_quest_party_rooms set status='started',started_at=now()
  where id=p_room_id and room_type='custom' and host_id=auth.uid() and status='waiting';
  if not found then raise exception 'Only the host can start a waiting custom room.'; end if;
end; $$;

create or replace function public.ua_quest_party_leave(p_room_id uuid)
returns void language plpgsql security definer set search_path = public, auth as $$
declare r public.ua_quest_party_rooms%rowtype;
begin
  select * into r from public.ua_quest_party_rooms where id=p_room_id for update;
  if not found then return; end if;
  if r.host_id=auth.uid() then
    update public.ua_quest_party_rooms set status='closed' where id=p_room_id and room_type='custom' and status='waiting';
  end if;
  update public.ua_quest_party_members set status='left',decided_at=now()
    where room_id=p_room_id and player_id=auth.uid() and status in ('accepted','pending');
end; $$;

revoke all on function public.ua_ensure_quest_auto_room(uuid) from public, anon, authenticated;
revoke all on function public.ua_quest_party_page_trigger() from public, anon, authenticated;
revoke all on function public.ua_quest_party_create(uuid,text,text,text) from public, anon;
revoke all on function public.ua_quest_party_join(uuid,text) from public, anon;
revoke all on function public.ua_quest_party_decide(uuid,text) from public, anon;
revoke all on function public.ua_quest_party_start(uuid) from public, anon;
revoke all on function public.ua_quest_party_leave(uuid) from public, anon;
grant execute on function public.ua_quest_party_create(uuid,text,text,text) to authenticated;
grant execute on function public.ua_quest_party_join(uuid,text) to authenticated;
grant execute on function public.ua_quest_party_decide(uuid,text) to authenticated;
grant execute on function public.ua_quest_party_start(uuid) to authenticated;
grant execute on function public.ua_quest_party_leave(uuid) to authenticated;
