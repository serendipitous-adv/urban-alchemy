-- Quest Party consensus start and automatic full-lobby start.
alter table public.ua_quest_party_members add column if not exists start_requested_at timestamptz;

create or replace function public.ua_quest_party_membership_autostart()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_room public.ua_quest_party_rooms%rowtype; v_count integer;
begin
  if tg_op = 'UPDATE' and new.status is not distinct from old.status then return new; end if;
  if new.status <> 'accepted' then return new; end if;
  select * into v_room from public.ua_quest_party_rooms where id=new.room_id and status='waiting' for update;
  if not found then return new; end if;
  update public.ua_quest_party_members set start_requested_at=null where room_id=new.room_id;
  select count(*) into v_count from public.ua_quest_party_members where room_id=new.room_id and status='accepted';
  if v_count >= v_room.capacity then
    update public.ua_quest_party_rooms set status='started',started_at=now() where id=new.room_id and status='waiting';
  end if;
  return new;
end; $$;

drop trigger if exists ua_quest_party_membership_autostart on public.ua_quest_party_members;
create trigger ua_quest_party_membership_autostart after insert or update of status
on public.ua_quest_party_members for each row execute function public.ua_quest_party_membership_autostart();

create or replace function public.ua_quest_party_request_start(p_room_id uuid)
returns void language plpgsql security definer set search_path = public, auth as $$
declare v_room public.ua_quest_party_rooms%rowtype; v_count integer; v_votes integer; v_minimum integer;
begin
  if auth.uid() is null then raise exception 'Sign in to start a Quest.'; end if;
  select * into v_room from public.ua_quest_party_rooms where id=p_room_id and status='waiting' for update;
  if not found then raise exception 'This Quest lobby is no longer waiting.'; end if;
  if not exists(select 1 from public.ua_quest_party_members where room_id=p_room_id and player_id=auth.uid() and status='accepted')
    then raise exception 'Join this lobby before voting to start.'; end if;
  select count(*) into v_count from public.ua_quest_party_members where room_id=p_room_id and status='accepted';
  v_minimum := coalesce(public.ua_quest_party_minimum(v_room.quest_id),3);
  if v_count < v_minimum then raise exception 'The minimum of % players has not been reached.',v_minimum; end if;
  update public.ua_quest_party_members set start_requested_at=coalesce(start_requested_at,now())
    where room_id=p_room_id and player_id=auth.uid() and status='accepted';
  select count(*) into v_votes from public.ua_quest_party_members
    where room_id=p_room_id and status='accepted' and start_requested_at is not null;
  if v_votes=v_count then
    update public.ua_quest_party_rooms set status='started',started_at=now() where id=p_room_id and status='waiting';
  end if;
end; $$;

revoke all on function public.ua_quest_party_membership_autostart() from public,anon,authenticated;
revoke all on function public.ua_quest_party_request_start(uuid) from public,anon;
grant execute on function public.ua_quest_party_request_start(uuid) to authenticated;
