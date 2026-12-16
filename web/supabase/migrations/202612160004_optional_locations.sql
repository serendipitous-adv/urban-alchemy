-- Optional City / State context for profiles, guilds, and manually hosted parties.
-- Existing records remain unset. Auto Start Rooms are explicitly location independent.
alter table public.profiles add column if not exists location_city text, add column if not exists location_state text;
alter table public.profiles drop constraint if exists profiles_location_pair_check;
alter table public.profiles add constraint profiles_location_pair_check check ((location_city is null and location_state is null) or (location_city is not null and location_state is not null and char_length(trim(location_city)) between 1 and 80 and char_length(trim(location_state)) between 1 and 80));
alter table public.guilds add column if not exists location_city text, add column if not exists location_state text;
alter table public.guilds drop constraint if exists guilds_location_pair_check;
alter table public.guilds add constraint guilds_location_pair_check check ((location_city is null and location_state is null) or (location_city is not null and location_state is not null and char_length(trim(location_city)) between 1 and 80 and char_length(trim(location_state)) between 1 and 80));
alter table public.ua_quest_party_rooms add column if not exists location_city text, add column if not exists location_state text;
alter table public.ua_quest_party_rooms drop constraint if exists ua_quest_party_rooms_location_pair_check;
alter table public.ua_quest_party_rooms add constraint ua_quest_party_rooms_location_pair_check check (((location_city is null and location_state is null) or (location_city is not null and location_state is not null and char_length(trim(location_city)) between 1 and 80 and char_length(trim(location_state)) between 1 and 80)) and (room_type <> 'auto' or (location_city is null and location_state is null)));

create or replace function public.ua_quest_party_create(p_quest_id uuid,p_name text,p_visibility text,p_admission text,p_location_city text,p_location_state text)
returns uuid language plpgsql security definer set search_path=public,auth as $$
declare v_room_id uuid; v_code text; v_capacity integer; v_city text:=nullif(trim(coalesce(p_location_city,'')),''); v_state text:=nullif(trim(coalesce(p_location_state,'')),'');
begin
  if auth.uid() is null then raise exception 'Sign in to create a room.'; end if;
  if not exists(select 1 from public.ua_quest_pages where id=p_quest_id and status='published') then raise exception 'This Quest is not available.'; end if;
  if char_length(trim(coalesce(p_name,''))) not between 2 and 80 then raise exception 'Room name must be 2–80 characters.'; end if;
  if p_visibility not in ('public','private') then raise exception 'Choose public or private visibility.'; end if;
  if (p_visibility='private' and p_admission<>'invite') or (p_visibility='public' and p_admission not in ('open','approval')) then raise exception 'Choose a valid admission setting.'; end if;
  if (v_city is null) <> (v_state is null) then raise exception 'Choose both a city and a state, or leave both blank.'; end if;
  if length(coalesce(v_city,''))>80 or length(coalesce(v_state,''))>80 then raise exception 'Location values must be 80 characters or fewer.'; end if;
  if exists(select 1 from public.ua_quest_party_rooms r where r.quest_id=p_quest_id and r.host_id=auth.uid() and r.room_type='custom' and r.status in ('waiting','started')) then raise exception 'You are already hosting a party for this Quest. Close it before hosting another.'; end if;
  v_capacity:=coalesce(public.ua_quest_party_capacity(p_quest_id),3);
  if p_visibility='private' then v_code:=upper(substr(encode(gen_random_bytes(8),'hex'),1,10)); end if;
  insert into public.ua_quest_party_rooms(quest_id,host_id,room_type,name,visibility,admission,invite_code,capacity,location_city,location_state)
  values(p_quest_id,auth.uid(),'custom',trim(p_name),p_visibility,p_admission,v_code,v_capacity,v_city,v_state) returning id into v_room_id;
  insert into public.ua_quest_party_members(room_id,player_id,status) values(v_room_id,auth.uid(),'accepted');
  return v_room_id;
end; $$;

-- Preserve the original RPC signature for clients already deployed.
create or replace function public.ua_quest_party_create(p_quest_id uuid,p_name text,p_visibility text,p_admission text)
returns uuid language sql security definer set search_path=public,auth as $$
  select public.ua_quest_party_create(p_quest_id,p_name,p_visibility,p_admission,null,null);
$$;

create or replace function public.ua_quest_party_set_location(p_room_id uuid,p_city text,p_state text)
returns void language plpgsql security definer set search_path=public,auth as $$
declare v_city text:=nullif(trim(coalesce(p_city,'')),''); v_state text:=nullif(trim(coalesce(p_state,'')),'');
begin
  if auth.uid() is null then raise exception 'Sign in to update a party location.'; end if;
  if (v_city is null) <> (v_state is null) then raise exception 'Choose both a city and a state, or leave both blank.'; end if;
  if length(coalesce(v_city,''))>80 or length(coalesce(v_state,''))>80 then raise exception 'Location values must be 80 characters or fewer.'; end if;
  update public.ua_quest_party_rooms set location_city=v_city,location_state=v_state where id=p_room_id and host_id=auth.uid() and room_type='custom' and status='waiting';
  if not found then raise exception 'Only the host can change the location of a party that is still forming.'; end if;
end; $$;
revoke all on function public.ua_quest_party_create(uuid,text,text,text,text,text) from public,anon;
revoke all on function public.ua_quest_party_create(uuid,text,text,text) from public,anon;
revoke all on function public.ua_quest_party_set_location(uuid,text,text) from public,anon;
grant execute on function public.ua_quest_party_create(uuid,text,text,text,text,text) to authenticated;
grant execute on function public.ua_quest_party_create(uuid,text,text,text) to authenticated;
grant execute on function public.ua_quest_party_set_location(uuid,text,text) to authenticated;
