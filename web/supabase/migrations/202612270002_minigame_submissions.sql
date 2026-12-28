-- Traceable player mini-game contributions and GitHub PR metadata.
-- Code remains in the repository; this table records UA identity, quest context,
-- review state, and the exact PR/commit associated with each contribution.

create table if not exists public.ua_minigame_submissions (
  id uuid primary key,
  quest_id uuid not null references public.ua_quest_pages(id) on delete restrict,
  submitted_by uuid not null references auth.users(id) on delete restrict,
  game_slug text not null check (game_slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  game_title text not null check (char_length(trim(game_title)) between 2 and 80),
  game_description text not null check (char_length(trim(game_description)) between 10 and 500),
  manifest jsonb not null check (jsonb_typeof(manifest) = 'object'),
  status text not null default 'submitting'
    check (status in ('submitting','submitted','changes_requested','creator_approved','declined','merged','failed','archived')),
  github_repository text not null,
  github_pr_number integer,
  github_pr_url text,
  github_branch text,
  head_sha text,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  review_note text,
  failure_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  merged_at timestamptz,
  constraint ua_minigame_submission_pr_pair check (
    (github_pr_number is null and github_pr_url is null)
    or (github_pr_number is not null and github_pr_url is not null)
  )
);

create index if not exists ua_minigame_submissions_quest_idx
  on public.ua_minigame_submissions (quest_id, status, created_at desc);
create index if not exists ua_minigame_submissions_player_idx
  on public.ua_minigame_submissions (submitted_by, created_at desc);

alter table public.ua_minigame_submissions enable row level security;
revoke all on public.ua_minigame_submissions from public, anon, authenticated;
grant select on public.ua_minigame_submissions to authenticated;

drop policy if exists "Players can read their mini-game submissions" on public.ua_minigame_submissions;

create policy "Players can read their mini-game submissions"
  on public.ua_minigame_submissions for select to authenticated
  using (
    public.ua_is_active_player()
    and (
      submitted_by = auth.uid()
      or exists (
        select 1 from public.ua_quest_pages q
        where q.id = quest_id and q.creator_id = auth.uid()
      )
    )
  );

drop trigger if exists ua_block_deactivated_player_writes on public.ua_minigame_submissions;
create trigger ua_block_deactivated_player_writes
  before insert or update or delete on public.ua_minigame_submissions
  for each row execute function public.ua_block_deactivated_player_writes();

create or replace function public.ua_touch_minigame_submission()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  new.updated_at := now();
  return new;
end;
$function$;

drop trigger if exists ua_minigame_submissions_touch on public.ua_minigame_submissions;
create trigger ua_minigame_submissions_touch
  before update on public.ua_minigame_submissions
  for each row execute function public.ua_touch_minigame_submission();

comment on table public.ua_minigame_submissions is
  'Traceable player-authored mini-game packages and their GitHub pull-request review lifecycle. Game source lives in the repository.';
