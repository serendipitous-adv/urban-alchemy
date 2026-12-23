-- Share written reflections and photos from completed Quest party attempts.
create table if not exists public.ua_quest_experiences (
  id uuid primary key default gen_random_uuid(),
  quest_id uuid not null references public.ua_quest_pages(id) on delete cascade,
  attempt_id uuid not null references public.ua_quest_attempts(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  story text not null default '',
  photo_path text,
  created_at timestamptz not null default now(),
  constraint ua_quest_experiences_story_length_check check (length(story) <= 5000),
  constraint ua_quest_experiences_content_check check (length(btrim(story)) > 0 or photo_path is not null),
  constraint ua_quest_experiences_photo_path_check check (
    photo_path is null or (
      length(btrim(photo_path)) > 0
      and photo_path ~ '^[0-9a-fA-F-]{36}/updates/[^/]+\.(jpg|jpeg|png|webp|gif)$'
    )
  ),
  constraint ua_quest_experiences_attempt_author_key unique (attempt_id, author_id)
);
create index if not exists ua_quest_experiences_quest_created
  on public.ua_quest_experiences(quest_id, created_at desc);
alter table public.ua_quest_experiences enable row level security;

drop policy if exists "Players can read published Quest experiences" on public.ua_quest_experiences;
create policy "Players can read published Quest experiences"
on public.ua_quest_experiences for select to authenticated
using (
  exists (
    select 1 from public.ua_quest_pages q
    where q.id = ua_quest_experiences.quest_id
      and q.status = 'published'
      and (length(btrim(ua_quest_experiences.story)) = 0
        or coalesce((q.module_config #>> '{experiences,settings,allowStories}')::boolean, true))
      and (ua_quest_experiences.photo_path is null
        or coalesce((q.module_config #>> '{experiences,settings,allowPhotos}')::boolean, true))
  )
);

drop policy if exists "Party members can share completed Quest experiences" on public.ua_quest_experiences;
create policy "Party members can share completed Quest experiences"
on public.ua_quest_experiences for insert to authenticated
with check (
  author_id = auth.uid()
  and (
    length(btrim(story)) = 0
    or exists (
      select 1 from public.ua_quest_pages q
      where q.id = ua_quest_experiences.quest_id and q.status = 'published'
        and coalesce((q.module_config #>> '{experiences,settings,allowStories}')::boolean, true)
    )
  )
  and (
    photo_path is null
    or (
      photo_path like auth.uid()::text || '/updates/%'
      and exists (
        select 1 from public.ua_quest_pages q
        where q.id = ua_quest_experiences.quest_id and q.status = 'published'
          and coalesce((q.module_config #>> '{experiences,settings,allowPhotos}')::boolean, true)
      )
    )
  )
  and exists (
    select 1
    from public.ua_quest_attempts a
    join public.ua_quest_party_members m on m.room_id = a.room_id
    where a.id = ua_quest_experiences.attempt_id
      and a.quest_id = ua_quest_experiences.quest_id
      and a.outcome in ('success','failure')
      and m.player_id = auth.uid()
      and m.status in ('accepted','left')
  )
);

drop policy if exists "Authors and Quest creators can delete experiences" on public.ua_quest_experiences;
create policy "Authors and Quest creators can delete experiences"
on public.ua_quest_experiences for delete to authenticated
using (
  author_id = auth.uid()
  or exists (
    select 1 from public.ua_quest_pages q
    where q.id = ua_quest_experiences.quest_id and q.creator_id = auth.uid()
  )
);
grant select, insert, delete on public.ua_quest_experiences to authenticated;


-- Preserve read access to a player's own attempt history if they leave after participating.
drop policy if exists "Party members can read Quest attempts" on public.ua_quest_attempts;
create policy "Party members can read Quest attempts"
on public.ua_quest_attempts for select to authenticated
using (
  exists (
    select 1 from public.ua_quest_party_members m
    where m.room_id = ua_quest_attempts.room_id
      and m.player_id = auth.uid()
      and m.status in ('accepted','left')
  )
);

drop policy if exists "Party members can read attempt side quests" on public.ua_quest_attempt_sidequests;
create policy "Party members can read attempt side quests"
on public.ua_quest_attempt_sidequests for select to authenticated
using (
  exists (
    select 1
    from public.ua_quest_attempts a
    join public.ua_quest_party_members m on m.room_id = a.room_id
    where a.id = ua_quest_attempt_sidequests.attempt_id
      and m.player_id = auth.uid()
      and m.status in ('accepted','left')
  )
);
