-- Backfill the default mini-game side quest onto every Quest page that
-- predates migration 202612170006. The NOT EXISTS guard makes this safe to
-- rerun and preserves any existing matching entry.
insert into public.ua_quest_sidequest_suggestions (
  quest_id,
  submitted_by,
  body,
  name,
  description,
  status,
  reviewed_by,
  reviewed_at
)
select
  q.id,
  q.creator_id,
  'Design and build a playable mini-game inspired by this Quest. Share it so other players can play using their Urban Alchemy avatars.',
  'Create a mini-game for this quest',
  'Design and build a playable mini-game inspired by this Quest. Share it so other players can play using their Urban Alchemy avatars.',
  'approved',
  q.creator_id,
  now()
from public.ua_quest_pages q
where q.creator_id is not null
  and not exists (
    select 1
    from public.ua_quest_sidequest_suggestions s
    where s.quest_id = q.id
      and s.name = 'Create a mini-game for this quest'
  );
