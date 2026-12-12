-- Community-suggested quest vocabulary and primitive requests.
-- Suggestions are user-authored proposals, never executable engine definitions.
-- Personal vocabulary can be saved immediately without becoming executable engine behavior.
create table if not exists public.quest_vocabulary (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  term text not null check (char_length(trim(term)) between 2 and 80),
  normalized_term text not null check (char_length(trim(normalized_term)) between 2 and 80),
  description text not null check (char_length(trim(description)) between 8 and 1200),
  created_at timestamptz not null default now(),
  unique (user_id, normalized_term)
);
alter table public.quest_vocabulary enable row level security;
drop policy if exists "Players manage their own quest vocabulary" on public.quest_vocabulary;
create policy "Players manage their own quest vocabulary"
  on public.quest_vocabulary for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
grant select, insert, update, delete on public.quest_vocabulary to authenticated;

create table if not exists public.quest_primitive_proposals (
  id uuid primary key default gen_random_uuid(),
  submitted_by uuid not null references auth.users(id) on delete cascade,
  vocabulary_id uuid references public.quest_vocabulary(id) on delete set null,
  name text not null check (char_length(trim(name)) between 2 and 80),
  normalized_name text not null check (char_length(trim(normalized_name)) between 2 and 80),
  description text not null check (char_length(trim(description)) between 8 and 1200),
  example_quest text,
  status text not null default 'received'
    check (status in ('received','under_review','accepted','in_development','available','declined')),
  review_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists quest_primitive_proposals_normalized_name_idx
  on public.quest_primitive_proposals (normalized_name);
create index if not exists quest_primitive_proposals_submitter_created_idx
  on public.quest_primitive_proposals (submitted_by, created_at desc);

alter table public.quest_primitive_proposals enable row level security;

drop policy if exists "Players can submit primitive proposals" on public.quest_primitive_proposals;
create policy "Players can submit primitive proposals"
  on public.quest_primitive_proposals for insert to authenticated
  with check (submitted_by = auth.uid());

drop policy if exists "Players can read their primitive proposals" on public.quest_primitive_proposals;
create policy "Players can read their primitive proposals"
  on public.quest_primitive_proposals for select to authenticated
  using (submitted_by = auth.uid());

grant insert, select on public.quest_primitive_proposals to authenticated;

create or replace function public.ua_notify_primitive_proposal_status()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status is distinct from old.status then
    insert into public.platform_notifications (
      user_id, module_key, event_type, title, body, href, payload
    ) values (
      new.submitted_by,
      'quests',
      'primitive_proposal_' || new.status,
      'Your quest idea has an update',
      case new.status
        when 'under_review' then 'Your suggested building block is now being reviewed.'
        when 'accepted' then 'Your suggested building block has been accepted for development.'
        when 'in_development' then 'Your suggested building block is being built.'
        when 'available' then 'Your suggested building block is now available in the quest builder.'
        when 'declined' then coalesce(new.review_note, 'Your suggestion will not be added at this time.')
        else 'The status of your suggested building block has changed.'
      end,
      '#/quests/Create',
      jsonb_build_object('proposal_id', new.id, 'status', new.status, 'name', new.name)
    );
  end if;
  return new;
end;
$$;

drop trigger if exists quest_primitive_proposal_status_notification on public.quest_primitive_proposals;
create trigger quest_primitive_proposal_status_notification
  after update of status on public.quest_primitive_proposals
  for each row execute function public.ua_notify_primitive_proposal_status();

-- Deterministically group repeated community requests by normalized vocabulary.
-- This review view is service-role only; player submissions remain private.
create or replace view public.quest_primitive_proposal_candidates as
select
  normalized_name,
  min(name) as display_name,
  count(*)::integer as submission_count,
  min(created_at) as first_submitted_at,
  max(created_at) as last_submitted_at,
  jsonb_agg(
    jsonb_build_object(
      'proposal_id', id,
      'description', description,
      'example_quest', example_quest,
      'submitted_at', created_at,
      'status', status
    ) order by created_at desc
  ) as submissions
from public.quest_primitive_proposals
group by normalized_name;

revoke all on public.quest_primitive_proposal_candidates from anon, authenticated;
grant select on public.quest_primitive_proposal_candidates to service_role;
