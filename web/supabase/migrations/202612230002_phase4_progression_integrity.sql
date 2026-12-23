-- Phase 4: unanimous Quest outcomes, immutable participant roster, fair-play reports,
-- and server-authored completion progression.
begin;

create table if not exists public.ua_quest_attempt_participants (
  attempt_id uuid not null references public.ua_quest_attempts(id) on delete cascade,
  player_id uuid not null references auth.users(id) on delete cascade,
  joined_at timestamptz not null default now(),
  vote_eligible boolean not null default true,
  primary key (attempt_id, player_id)
);
create index if not exists ua_quest_attempt_participants_player_idx
  on public.ua_quest_attempt_participants(player_id, attempt_id);

create table if not exists public.ua_quest_attempt_votes (
  attempt_id uuid not null,
  player_id uuid not null,
  outcome text not null check (outcome in ('success','failure')),
  voted_at timestamptz not null default now(),
  primary key (attempt_id, player_id),
  foreign key (attempt_id, player_id)
    references public.ua_quest_attempt_participants(attempt_id, player_id) on delete cascade
);

create table if not exists public.ua_quest_participation_reports (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null,
  reporter_id uuid not null,
  reported_player_id uuid not null,
  details text not null default '',
  created_at timestamptz not null default now(),
  review_status text not null default 'pending' check (review_status in ('pending','reviewed','dismissed')),
  constraint ua_quest_participation_reports_not_self check (reporter_id <> reported_player_id),
  constraint ua_quest_participation_reports_once unique (attempt_id, reporter_id, reported_player_id),
  foreign key (attempt_id, reporter_id)
    references public.ua_quest_attempt_participants(attempt_id, player_id) on delete cascade,
  foreign key (attempt_id, reported_player_id)
    references public.ua_quest_attempt_participants(attempt_id, player_id) on delete cascade,
  constraint ua_quest_participation_reports_details_length check (char_length(details) <= 500)
);

alter table public.ua_quest_attempt_participants enable row level security;
alter table public.ua_quest_attempt_votes enable row level security;
alter table public.ua_quest_participation_reports enable row level security;

create or replace function public.ua_is_quest_attempt_participant(p_attempt_id uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $
  select exists (
    select 1 from public.ua_quest_attempt_participants
    where attempt_id = p_attempt_id and player_id = auth.uid()
  );
$;
revoke all on function public.ua_is_quest_attempt_participant(uuid) from public, anon;
grant execute on function public.ua_is_quest_attempt_participant(uuid) to authenticated;

drop policy if exists "Attempt participants can read their roster" on public.ua_quest_attempt_participants;
create policy "Attempt participants can read their roster"
on public.ua_quest_attempt_participants for select to authenticated
using (public.ua_is_quest_attempt_participant(attempt_id));

drop policy if exists "Attempt participants can read votes" on public.ua_quest_attempt_votes;
create policy "Attempt participants can read votes"
on public.ua_quest_attempt_votes for select to authenticated
using (public.ua_is_quest_attempt_participant(attempt_id));

grant select on public.ua_quest_attempt_participants, public.ua_quest_attempt_votes to authenticated;
revoke all on public.ua_quest_participation_reports from public, anon, authenticated;

-- Snapshot every player who was accepted before the party started. Those who left
-- before start remain reportable, but only still-accepted players are required to vote.
create or replace function public.ua_snapshot_quest_attempt_participants()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare v_attempt_id uuid;
begin
  if old.status is distinct from 'started' and new.status = 'started' then
    select id into v_attempt_id from public.ua_quest_attempts where room_id = new.id;
    if v_attempt_id is null then
      raise exception 'Quest attempt must exist before its participant roster is captured.';
    end if;
    insert into public.ua_quest_attempt_participants(attempt_id, player_id, vote_eligible)
    select v_attempt_id, m.player_id, (m.status = 'accepted')
    from public.ua_quest_party_members m
    where m.room_id = new.id
      and m.status in ('accepted','left')
      and m.requested_at <= coalesce(new.started_at, now())
    on conflict (attempt_id, player_id) do nothing;
  end if;
  return new;
end;
$$;
revoke all on function public.ua_snapshot_quest_attempt_participants() from public, anon, authenticated;
drop trigger if exists ua_snapshot_quest_attempt_participants on public.ua_quest_party_rooms;
create trigger ua_snapshot_quest_attempt_participants
after update of status on public.ua_quest_party_rooms
for each row execute function public.ua_snapshot_quest_attempt_participants();

-- Backfill rosters for attempts that started before this migration.
insert into public.ua_quest_attempt_participants(attempt_id, player_id, vote_eligible)
select a.id, m.player_id, (m.status = 'accepted')
from public.ua_quest_attempts a
join public.ua_quest_party_members m on m.room_id = a.room_id
where m.status in ('accepted','left') and m.requested_at <= a.started_at
on conflict (attempt_id, player_id) do nothing;

create or replace function public.ua_cast_quest_attempt_vote(p_room_id uuid, p_outcome text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_attempt_id uuid;
  v_total integer;
  v_success integer;
  v_failure integer;
  v_final text;
begin
  if auth.uid() is null then raise exception 'Sign in to vote on the Quest outcome.'; end if;
  if p_outcome is null or p_outcome not in ('success','failure') then raise exception 'Choose success or failure.'; end if;

  select a.id into v_attempt_id
  from public.ua_quest_attempts a
  join public.ua_quest_party_rooms r on r.id = a.room_id
  where r.id = p_room_id and r.status = 'started' and a.outcome = 'pending'
  for update of a;

  if v_attempt_id is null then raise exception 'This Quest attempt is already resolved or unavailable.'; end if;
  if not exists (
    select 1 from public.ua_quest_attempt_participants p
    where p.attempt_id = v_attempt_id and p.player_id = auth.uid() and p.vote_eligible
  ) then raise exception 'Only an active player from the starting party can vote.'; end if;

  insert into public.ua_quest_attempt_votes(attempt_id, player_id, outcome)
  values (v_attempt_id, auth.uid(), p_outcome)
  on conflict (attempt_id, player_id)
  do update set outcome = excluded.outcome, voted_at = now();

  select count(*) into v_total
  from public.ua_quest_attempt_participants
  where attempt_id = v_attempt_id and vote_eligible;
  select count(*) filter (where v.outcome = 'success'),
         count(*) filter (where v.outcome = 'failure')
    into v_success, v_failure
  from public.ua_quest_attempt_votes v
  join public.ua_quest_attempt_participants p
    on p.attempt_id = v.attempt_id and p.player_id = v.player_id
  where v.attempt_id = v_attempt_id and p.vote_eligible;

  if v_total > 0 and v_success = v_total then v_final := 'success';
  elsif v_total > 0 and v_failure = v_total then v_final := 'failure';
  end if;

  if v_final is not null then
    update public.ua_quest_attempts
    set outcome = v_final, completed_at = now(), completed_by = null
    where id = v_attempt_id and outcome = 'pending';
    update public.ua_quest_attempt_sidequests
    set outcome = v_final where attempt_id = v_attempt_id and outcome = 'pending';
    update public.ua_quest_party_rooms
    set outcome = v_final where id = p_room_id and status = 'started' and outcome is null;
  end if;

  return jsonb_build_object(
    'attempt_id', v_attempt_id,
    'participant_count', v_total,
    'success_votes', v_success,
    'failure_votes', v_failure,
    'my_vote', p_outcome,
    'outcome', coalesce(v_final, 'pending')
  );
end;
$$;
revoke all on function public.ua_cast_quest_attempt_vote(uuid,text) from public, anon;
grant execute on function public.ua_cast_quest_attempt_vote(uuid,text) to authenticated;

-- Disable the superseded first-submission-wins RPC and direct client writes to
-- progression/attempt ledgers. Trusted triggers and SECURITY DEFINER RPCs remain the write path.
revoke all on function public.ua_complete_quest_attempt(uuid,text) from public, anon, authenticated;
revoke insert, update, delete on public.ua_xp_ledger from public, anon, authenticated;
revoke insert, update, delete on public.ua_player_achievements from public, anon, authenticated;
revoke insert, update, delete on public.ua_player_progress_events from public, anon, authenticated;
revoke insert, update, delete on public.ua_quest_attempts from public, anon, authenticated;
revoke insert, update, delete on public.ua_quest_attempt_sidequests from public, anon, authenticated;
revoke insert, update, delete on public.ua_quest_party_rooms from public, anon, authenticated;
revoke insert, update, delete on public.ua_quest_party_members from public, anon, authenticated;
revoke insert, update, delete on public.ua_quest_attempt_participants from public, anon, authenticated;
revoke insert, update, delete on public.ua_quest_attempt_votes from public, anon, authenticated;
revoke insert, update, delete on public.ua_quest_participation_reports from public, anon, authenticated;

-- Individual reports are only available after the shared attempt is resolved.
-- The report is persisted and routed to the existing private @serendipity report inbox.
create or replace function public.ua_report_quest_noncompletion(
  p_room_id uuid, p_reported_player_id uuid, p_details text default ''
) returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_attempt_id uuid;
  v_report_id uuid;
  v_reporter uuid := auth.uid();
  v_reported_name text;
  v_quest_title text;
begin
  if v_reporter is null then raise exception 'Sign in to submit a participation report.'; end if;
  if p_reported_player_id is null or p_reported_player_id = v_reporter then
    raise exception 'Choose another participant to report.';
  end if;
  if char_length(coalesce(p_details,'')) > 500 then raise exception 'Report notes must be 500 characters or fewer.'; end if;

  select a.id, q.title into v_attempt_id, v_quest_title
  from public.ua_quest_attempts a
  join public.ua_quest_party_rooms r on r.id = a.room_id
  join public.ua_quest_pages q on q.id = a.quest_id
  where r.id = p_room_id and a.outcome in ('success','failure');

  if v_attempt_id is null then raise exception 'Reports become available after the Quest outcome is agreed.'; end if;
  if not exists (select 1 from public.ua_quest_attempt_participants where attempt_id=v_attempt_id and player_id=v_reporter and vote_eligible)
     or not exists (select 1 from public.ua_quest_attempt_participants where attempt_id=v_attempt_id and player_id=p_reported_player_id) then
    raise exception 'You must have participated in the Quest, and the reported player must belong to the original party.';
  end if;

  insert into public.ua_quest_participation_reports(attempt_id,reporter_id,reported_player_id,details)
  values(v_attempt_id,v_reporter,p_reported_player_id,left(trim(coalesce(p_details,'')),500))
  returning id into v_report_id;

  select coalesce(nullif(trim(display_name),''),'Player') into v_reported_name
  from public.profiles where id=p_reported_player_id;

  perform public.ua_submit_problem_report(
    'Quest participation report',
    'Quest: ' || coalesce(v_quest_title,'Unknown Quest') ||
    E'\nReported player: ' || coalesce(v_reported_name,'Player') ||
    E'\nAttempt: ' || v_attempt_id::text ||
    E'\nReport: ' || coalesce(nullif(trim(p_details),''),'No additional details provided.') ||
    E'\nReport record: ' || v_report_id::text,
    'QUEST PARTICIPATION',
    null,
    '/quests',
    now()
  );

  return v_report_id;
exception
  when unique_violation then
    raise exception 'You have already reported this player for this Quest attempt.';
end;
$$;
revoke all on function public.ua_report_quest_noncompletion(uuid,uuid,text) from public, anon;
grant execute on function public.ua_report_quest_noncompletion(uuid,uuid,text) to authenticated;

-- Only successful shared attempts count as completed Quests. Event recording is
-- server-triggered, idempotent, and awards each starting participant once per attempt.
create or replace function public.ua_progress_quest_attempt_completed()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare v_player uuid;
begin
  if old.outcome = 'pending' and new.outcome = 'success' then
    for v_player in
      select player_id from public.ua_quest_attempt_participants
      where attempt_id = new.id and vote_eligible order by player_id
    loop
      perform public.ua_record_player_progress_event(
        v_player, 'quest.completed', 'quest-attempt:' || new.id::text,
        jsonb_build_object('attempt_id',new.id,'quest_id',new.quest_id,'room_id',new.room_id)
      );
      perform public.ua_record_player_progress_event(
        v_player, 'quest.first_complete', 'quest-attempt:' || new.id::text,
        jsonb_build_object('attempt_id',new.id,'quest_id',new.quest_id,'room_id',new.room_id)
      );
    end loop;
  end if;
  return new;
end;
$$;
revoke all on function public.ua_progress_quest_attempt_completed() from public, anon, authenticated;
drop trigger if exists ua_progress_quest_attempt_completed on public.ua_quest_attempts;
create trigger ua_progress_quest_attempt_completed
after update of outcome on public.ua_quest_attempts
for each row execute function public.ua_progress_quest_attempt_completed();

update public.ua_achievement_definitions
set is_live = true
where achievement_key in ('first_quest_complete','quests_completed_3','quests_completed_10','quests_completed_25','quests_completed_50');

commit;
