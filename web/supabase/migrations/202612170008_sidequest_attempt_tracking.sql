-- Player-selected side quests are captured as immutable records on each Quest attempt.
alter table public.ua_quest_party_rooms add column if not exists outcome text check (outcome in ('success','failure'));
create table if not exists public.ua_player_sidequest_selections (
 quest_id uuid not null references public.ua_quest_pages(id) on delete cascade,
 sidequest_id uuid not null references public.ua_quest_sidequest_suggestions(id) on delete cascade,
 player_id uuid not null references auth.users(id) on delete cascade,
 selected_at timestamptz not null default now(), primary key (quest_id,player_id,sidequest_id));
create index if not exists ua_player_sidequest_selections_player on public.ua_player_sidequest_selections(player_id,quest_id);
create table if not exists public.ua_quest_attempts (
 id uuid primary key default gen_random_uuid(), room_id uuid not null unique references public.ua_quest_party_rooms(id) on delete cascade,
 quest_id uuid not null references public.ua_quest_pages(id) on delete cascade,
 outcome text not null default 'pending' check(outcome in ('pending','success','failure')),
 started_at timestamptz not null default now(), completed_at timestamptz, completed_by uuid references auth.users(id) on delete set null);
create index if not exists ua_quest_attempts_quest on public.ua_quest_attempts(quest_id,started_at desc);
create table if not exists public.ua_quest_attempt_sidequests (
 id uuid primary key default gen_random_uuid(), attempt_id uuid not null references public.ua_quest_attempts(id) on delete cascade,
 player_id uuid references auth.users(id) on delete set null,
 sidequest_id uuid references public.ua_quest_sidequest_suggestions(id) on delete set null,
 sidequest_name text not null, sidequest_description text not null, selected_at timestamptz not null,
 outcome text not null default 'pending' check(outcome in ('pending','success','failure')),
 unique(attempt_id,player_id,sidequest_name,selected_at));
create index if not exists ua_quest_attempt_sidequests_player on public.ua_quest_attempt_sidequests(player_id,attempt_id);

alter table public.ua_player_sidequest_selections enable row level security;
alter table public.ua_quest_attempts enable row level security;
alter table public.ua_quest_attempt_sidequests enable row level security;
drop policy if exists "Players can read their side quest selections" on public.ua_player_sidequest_selections;
create policy "Players can read their side quest selections" on public.ua_player_sidequest_selections for select to authenticated using(player_id=auth.uid());
drop policy if exists "Party members can read Quest attempts" on public.ua_quest_attempts;
create policy "Party members can read Quest attempts" on public.ua_quest_attempts for select to authenticated using(exists(select 1 from public.ua_quest_party_members m where m.room_id=ua_quest_attempts.room_id and m.player_id=auth.uid() and m.status='accepted'));
drop policy if exists "Party members can read attempt side quests" on public.ua_quest_attempt_sidequests;
create policy "Party members can read attempt side quests" on public.ua_quest_attempt_sidequests for select to authenticated using(exists(select 1 from public.ua_quest_attempts a join public.ua_quest_party_members m on m.room_id=a.room_id where a.id=ua_quest_attempt_sidequests.attempt_id and m.player_id=auth.uid() and m.status='accepted'));
grant select on public.ua_player_sidequest_selections,public.ua_quest_attempts,public.ua_quest_attempt_sidequests to authenticated;

create or replace function public.ua_toggle_quest_sidequest(p_quest_id uuid,p_sidequest_id uuid,p_selected boolean)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if auth.uid() is null then raise exception 'Sign in to add a side quest.'; end if;
 if p_selected is null then raise exception 'Choose whether to add or remove this side quest.'; end if;
 if not exists(select 1 from public.ua_quest_sidequest_suggestions s join public.ua_quest_pages q on q.id=s.quest_id where s.id=p_sidequest_id and s.quest_id=p_quest_id and s.status='approved' and q.status='published') then raise exception 'This side quest is not currently available.'; end if;
 if exists(select 1 from public.ua_quest_party_members m join public.ua_quest_party_rooms r on r.id=m.room_id join public.ua_quest_attempts a on a.room_id=r.id where r.quest_id=p_quest_id and m.player_id=auth.uid() and m.status='accepted' and r.status='started' and a.outcome='pending') then raise exception 'Your side quests are locked while this Quest attempt is underway.'; end if;
 if p_selected then
  insert into public.ua_player_sidequest_selections(quest_id,sidequest_id,player_id) values(p_quest_id,p_sidequest_id,auth.uid())
  on conflict(quest_id,player_id,sidequest_id) do update set selected_at=now();
 else
  delete from public.ua_player_sidequest_selections where quest_id=p_quest_id and sidequest_id=p_sidequest_id and player_id=auth.uid();
 end if;
 return p_selected;
end; $$;
revoke all on function public.ua_toggle_quest_sidequest(uuid,uuid,boolean) from public,anon;
grant execute on function public.ua_toggle_quest_sidequest(uuid,uuid,boolean) to authenticated;

create or replace function public.ua_snapshot_quest_attempt_sidequests()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare v_attempt_id uuid;
begin
 if old.status is distinct from 'started' and new.status='started' then
  insert into public.ua_quest_attempts(room_id,quest_id,started_at) values(new.id,new.quest_id,coalesce(new.started_at,now()))
  on conflict(room_id) do nothing returning id into v_attempt_id;
  if v_attempt_id is null then select id into v_attempt_id from public.ua_quest_attempts where room_id=new.id; end if;
  insert into public.ua_quest_attempt_sidequests(attempt_id,player_id,sidequest_id,sidequest_name,sidequest_description,selected_at)
  select v_attempt_id,s.player_id,s.sidequest_id,d.name,d.description,s.selected_at
  from public.ua_player_sidequest_selections s
  join public.ua_quest_sidequest_suggestions d on d.id=s.sidequest_id and d.quest_id=s.quest_id and d.status='approved'
  join public.ua_quest_party_members m on m.room_id=new.id and m.player_id=s.player_id and m.status='accepted'
  where s.quest_id=new.quest_id
  on conflict(attempt_id,player_id,sidequest_name,selected_at) do nothing;
 end if;
 return new;
end; $$;
revoke all on function public.ua_snapshot_quest_attempt_sidequests() from public,anon,authenticated;
drop trigger if exists ua_quest_party_snapshot_sidequests on public.ua_quest_party_rooms;
create trigger ua_quest_party_snapshot_sidequests after update of status on public.ua_quest_party_rooms for each row execute function public.ua_snapshot_quest_attempt_sidequests();

create or replace function public.ua_complete_quest_attempt(p_room_id uuid,p_outcome text)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare v_attempt_id uuid;
begin
 if auth.uid() is null then raise exception 'Sign in to record the Quest outcome.'; end if;
 if p_outcome is null or p_outcome not in ('success','failure') then raise exception 'Choose success or failure.'; end if;
 if not exists(select 1 from public.ua_quest_party_members where room_id=p_room_id and player_id=auth.uid() and status='accepted') then raise exception 'Only a member of this party can record its outcome.'; end if;
 select id into v_attempt_id from public.ua_quest_attempts where room_id=p_room_id and outcome='pending' for update;
 if v_attempt_id is null then raise exception 'This Quest attempt has already been completed or was not recorded.'; end if;
 update public.ua_quest_attempts set outcome=p_outcome,completed_at=now(),completed_by=auth.uid() where id=v_attempt_id and outcome='pending';
 if not found then raise exception 'This Quest attempt has already been completed.'; end if;
 update public.ua_quest_attempt_sidequests set outcome=p_outcome where attempt_id=v_attempt_id and outcome='pending';
 update public.ua_quest_party_rooms set outcome=p_outcome where id=p_room_id and status='started' and outcome is null;
end; $$;
revoke all on function public.ua_complete_quest_attempt(uuid,text) from public,anon;
grant execute on function public.ua_complete_quest_attempt(uuid,text) to authenticated;
