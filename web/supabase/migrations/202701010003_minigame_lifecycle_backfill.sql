-- Backfill canonical game identities for contributions approved before this migration.
insert into public.ua_minigames (
  game_id, originator_id, origin_quest_id, source_submission_id,
  game_slug, title, description, publication_status, published_at
)
select
  s.game_id, s.submitted_by, s.quest_id, s.id, s.game_slug,
  s.game_title, s.game_description,
  case when s.status = 'merged' then 'published' else 'pending' end,
  case when s.status = 'merged' then coalesce(s.merged_at, now()) else null end
from public.ua_minigame_submissions s
where s.status in ('creator_approved', 'merged')
on conflict (game_id) do nothing;

insert into public.ua_minigame_quest_placements (game_id, quest_id, added_by)
select s.game_id, s.quest_id, s.submitted_by
from public.ua_minigame_submissions s
where s.status in ('creator_approved', 'merged')
on conflict (game_id, quest_id) do nothing;
