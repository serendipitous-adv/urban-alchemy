-- Quest party console v2: derive room sizes from each Quest's saved party settings.
-- Existing memberships and in-progress sessions are preserved. Waiting rooms adopt
-- the current Quest capacity; no player is removed when a creator lowers the limit.

alter table public.ua_quest_party_rooms
  drop constraint if exists ua_quest_party_rooms_capacity_check;
alter table public.ua_quest_party_rooms
  add constraint ua_quest_party_rooms_capacity_check check (capacity between 1 and 100);

create or replace function public.ua_quest_party_capacity(p_quest_id uuid)
returns integer
language sql stable security definer
set search_path = public
as $$
  select case
    when coalesce(q.module_config #>> '{parties,settings,maximumPlayers}', '') ~ '^[0-9]+$'
      then greatest(1, least(100, (q.module_config #>> '{parties,settings,maximumPlayers}')::integer))
    else 3
  end
  from public.ua_quest_pages q
  where q.id = p_quest_id;
$$;

create or replace function public.ua_quest_party_minimum(p_quest_id uuid)
returns integer
language sql stable security definer
set search_path = public
as $$
  select least(
    public.ua_quest_party_capacity(p_quest_id),
    case
      when coalesce(q.module_config #>> '{parties,settings,minimumPlayers}', '') ~ '^[0-9]+$'
        then greatest(1, least(100, (q.module_config #>> '{parties,settings,minimumPlayers}')::integer))
      else 3
    end
  )
  from public.ua_quest_pages q
  where q.id = p_quest_id;
$$;

revoke all on function public.ua_quest_party_capacity(uuid) from public, anon, authenticated;
revoke all on function public.ua_quest_party_minimum(uuid) from public, anon, authenticated;

-- Update waiting rooms to the configured capacity without deleting or changing
-- any membership. Started sessions retain the capacity they began with.
update public.ua_quest_party_rooms r
set capacity = coalesce(public.ua_quest_party_capacity(r.quest_id), 3)
where r.status = 'waiting';

create or replace function public.ua_ensure_quest_auto_room(p_quest_id uuid)
returns uuid
language plpgsql security definer
set search_path = public, auth
as $$
declare v_room_id uuid; v_capacity integer;
begin
  v_capacity := coalesce(public.ua_quest_party_capacity(p_quest_id), 3);
  insert into public.ua_quest_party_rooms(quest_id, room_type, name, visibility, admission, capacity)
  select q.id, 'auto', 'Auto Start Room', 'public', 'open', v_capacity
  from public.ua_quest_pages q
  where q.id = p_quest_id and q.status = 'published'
  on conflict (quest_id) where room_type = 'auto' and status = 'waiting' do nothing;

  update public.ua_quest_party_rooms
  set capacity = v_capacity
  where quest_id = p_quest_id and room_type = 'auto' and status = 'waiting';

  select id into v_room_id
  from public.ua_quest_party_rooms
  where quest_id = p_quest_id and room_type = 'auto' and status = 'waiting';
  return v_room_id;
end;
$$;

create or replace function public.ua_quest_party_page_trigger()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  if new.status = 'published' then
    update public.ua_quest_party_rooms
    set capacity = coalesce(public.ua_quest_party_capacity(new.id), 3)
    where quest_id = new.id and status = 'waiting';
    perform public.ua_ensure_quest_auto_room(new.id);
  end if;
  return new;
end;
$$;

drop trigger if exists ua_quest_party_auto_room on public.ua_quest_pages;
create trigger ua_quest_party_auto_room
after insert or update of status, module_config on public.ua_quest_pages
for each row execute function public.ua_quest_party_page_trigger();

create or replace function public.ua_quest_party_replenish_auto_room()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  if old.room_type = 'auto' and old.status = 'waiting' and new.status = 'started' then
    insert into public.ua_quest_party_rooms(quest_id, room_type, name, visibility, admission, capacity)
    values(new.quest_id, 'auto', 'Auto Start Room', 'public', 'open',
      coalesce(public.ua_quest_party_capacity(new.quest_id), 3))
    on conflict (quest_id) where room_type = 'auto' and status = 'waiting' do nothing;
  end if;
  return new;
end;
$$;

drop trigger if exists ua_quest_party_replenish on public.ua_quest_party_rooms;
create trigger ua_quest_party_replenish
after update of status on public.ua_quest_party_rooms
for each row execute function public.ua_quest_party_replenish_auto_room();

create or replace function public.ua_quest_party_create(
  p_quest_id uuid, p_name text, p_visibility text, p_admission text
)
returns uuid
language plpgsql security definer
set search_path = public, auth
as $$
declare v_room_id uuid; v_code text; v_capacity integer;
begin
  if auth.uid() is null then raise exception 'Sign in to create a room.'; end if;
  if not exists(select 1 from public.ua_quest_pages where id=p_quest_id and status='published') then
    raise exception 'This Quest is not available.';
  end if;
  if char_length(trim(coalesce(p_name,''))) not between 2 and 80 then
    raise exception 'Room name must be 2–80 characters.';
  end if;
  if p_visibility not in ('public','private') then raise exception 'Choose public or private visibility.'; end if;
  if (p_visibility='private' and p_admission<>'invite')
    or (p_visibility='public' and p_admission not in ('open','approval')) then
    raise exception 'Choose a valid admission setting.';
  end if;
  if exists(
    select 1 from public.ua_quest_party_members m
    join public.ua_quest_party_rooms r on r.id=m.room_id
    where m.player_id=auth.uid() and r.quest_id=p_quest_id
      and m.status in ('accepted','pending') and r.status='waiting'
  ) then raise exception 'Leave your current room for this Quest before creating another.'; end if;

  v_capacity := coalesce(public.ua_quest_party_capacity(p_quest_id), 3);
  if p_visibility='private' then v_code := upper(substr(encode(gen_random_bytes(8),'hex'),1,10)); end if;
  insert into public.ua_quest_party_rooms(
    quest_id,host_id,room_type,name,visibility,admission,invite_code,capacity
  ) values(
    p_quest_id,auth.uid(),'custom',trim(p_name),p_visibility,p_admission,v_code,v_capacity
  ) returning id into v_room_id;
  insert into public.ua_quest_party_members(room_id,player_id,status)
  values(v_room_id,auth.uid(),'accepted');
  return v_room_id;
end;
$$;

create or replace function public.ua_quest_party_start(p_room_id uuid)
returns void
language plpgsql security definer
set search_path = public, auth
as $$
declare v_room public.ua_quest_party_rooms%rowtype; v_count integer; v_minimum integer;
begin
  select * into v_room
  from public.ua_quest_party_rooms
  where id=p_room_id and room_type='custom' and host_id=auth.uid() and status='waiting'
  for update;
  if not found then raise exception 'Only the host can start a waiting custom room.'; end if;

  select count(*) into v_count
  from public.ua_quest_party_members
  where room_id=p_room_id and status='accepted';
  v_minimum := coalesce(public.ua_quest_party_minimum(v_room.quest_id), 3);
  if v_count < v_minimum then
    raise exception 'This Quest requires at least % players to start. % player(s) are currently in the room.',
      v_minimum, v_count;
  end if;

  update public.ua_quest_party_rooms
  set status='started', started_at=now()
  where id=p_room_id;
end;
$$;

revoke all on function public.ua_ensure_quest_auto_room(uuid) from public, anon, authenticated;
revoke all on function public.ua_quest_party_page_trigger() from public, anon, authenticated;
revoke all on function public.ua_quest_party_replenish_auto_room() from public, anon, authenticated;
revoke all on function public.ua_quest_party_create(uuid,text,text,text) from public, anon;
revoke all on function public.ua_quest_party_start(uuid) from public, anon;
grant execute on function public.ua_quest_party_create(uuid,text,text,text) to authenticated;
grant execute on function public.ua_quest_party_start(uuid) to authenticated;

-- Backfill any missing Auto Start Rooms for already-published Quests.
select public.ua_ensure_quest_auto_room(id)
from public.ua_quest_pages
where status = 'published';
