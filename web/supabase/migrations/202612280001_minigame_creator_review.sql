-- Commit-bound creator review for Quest mini-game contributions.
alter table public.ua_minigame_submissions
  add column if not exists approved_head_sha text;

create or replace function public.ua_review_minigame_submission(
  p_submission_id uuid,
  p_decision text,
  p_review_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_submission public.ua_minigame_submissions%rowtype;
  v_creator_id uuid;
  v_user_id uuid := auth.uid();
  v_note text := nullif(left(trim(coalesce(p_review_note, '')), 1000), '');
begin
  if v_user_id is null then
    raise exception 'Sign in to review this contribution.';
  end if;
  if p_decision is null or p_decision not in ('approved', 'changes_requested', 'declined') then
    raise exception 'Choose a valid review decision.';
  end if;
  if not public.ua_is_active_player() or not public.ua_is_verified_player() then
    raise exception 'An active, verified player account is required.';
  end if;

  select * into v_submission
  from public.ua_minigame_submissions
  where id = p_submission_id
  for update;

  if not found then
    raise exception 'Mini-game contribution not found.';
  end if;

  select creator_id into v_creator_id
  from public.ua_quest_pages
  where id = v_submission.quest_id;

  if v_creator_id is distinct from v_user_id then
    raise exception 'Only the Quest creator can review this contribution.';
  end if;
  if v_submission.status not in ('submitted', 'changes_requested', 'creator_approved') then
    raise exception 'This contribution is not available for review.';
  end if;
  if v_submission.head_sha is null then
    raise exception 'The contribution has no recorded Git commit to review.';
  end if;

  update public.ua_minigame_submissions
  set status = case
        when p_decision = 'approved' then 'creator_approved'
        when p_decision = 'changes_requested' then 'changes_requested'
        else 'declined'
      end,
      reviewed_by = v_user_id,
      reviewed_at = now(),
      review_note = v_note,
      approved_head_sha = case when p_decision = 'approved' then v_submission.head_sha else null end
  where id = p_submission_id;
end;
$function$;

revoke all on function public.ua_review_minigame_submission(uuid, text, text) from public, anon;
grant execute on function public.ua_review_minigame_submission(uuid, text, text) to authenticated;

comment on column public.ua_minigame_submissions.approved_head_sha is
  'Exact Git commit approved by the Quest creator; maintainers must verify the PR head still matches before merging.';
