-- Allow a player to host one custom Quest party while also joining an Auto Start Room.
-- A player can participate in multiple rooms for the same Quest, but can host only one
-- custom room at a time. Party actions remain inside the Quest workspace.

create or replace function public.ua_quest_party_join(p_room_id uuid, p_invite_code text default null)
returns text language plpgsql security definer set search_path = public, auth as $$
declare r public.ua_quest_party_rooms%rowtype; v_count integer; v_status text;
begin
  if auth.uid() is null then raise exception 'Sign in to join a room.'; end if;
  select * into r from public.ua_quest_party_rooms where id=p_room_id for update;
  if not found or r.status<>'waiting' then raise exception 'This room is no longer accepting players.'; end if;
  if r.visibility='private' and (p_invite_code is null or upper(trim(p_invite_code))<>r.invite_code) then raise exception 'A valid room invitation code is required.'; end if;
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

create or replace function public.ua_quest_party_create(p_quest_id uuid, p_name text, p_visibility text, p_admission text)
returns uuid language plpgsql security definer set search_path = public, auth as $$
declare v_room_id uuid; v_code text; v_capacity integer;
begin
  if auth.uid() is null then raise exception 'Sign in to create a room.'; end if;
  if not exists(select 1 from public.ua_quest_pages where id=p_quest_id and status='published') then raise exception 'This Quest is not available.'; end if;
  if char_length(trim(coalesce(p_name,''))) not between 2 and 80 then raise exception 'Room name must be 2–80 characters.'; end if;
  if p_visibility not in ('public','private') then raise exception 'Choose public or private visibility.'; end if;
  if (p_visibility='private' and p_admission<>'invite') or (p_visibility='public' and p_admission not in ('open','approval')) then raise exception 'Choose a valid admission setting.'; end if;
  if exists(select 1 from public.ua_quest_party_rooms r where r.quest_id=p_quest_id and r.host_id=auth.uid() and r.room_type='custom' and r.status in ('waiting','started')) then raise exception 'You are already hosting a party for this Quest. Close it before hosting another.'; end if;
  v_capacity := coalesce(public.ua_quest_party_capacity(p_quest_id), 3);
  if p_visibility='private' then v_code := upper(substr(encode(gen_random_bytes(8),'hex'),1,10)); end if;
  insert into public.ua_quest_party_rooms(quest_id,host_id,room_type,name,visibility,admission,invite_code,capacity)
  values(p_quest_id,auth.uid(),'custom',trim(p_name),p_visibility,p_admission,v_code,v_capacity) returning id into v_room_id;
  insert into public.ua_quest_party_members(room_id,player_id,status) values(v_room_id,auth.uid(),'accepted');
  return v_room_id;
end; $$;

revoke all on function public.ua_quest_party_join(uuid,text) from public, anon;
revoke all on function public.ua_quest_party_create(uuid,text,text,text) from public, anon;
grant execute on function public.ua_quest_party_join(uuid,text) to authenticated;
grant execute on function public.ua_quest_party_create(uuid,text,text,text) to authenticated;
