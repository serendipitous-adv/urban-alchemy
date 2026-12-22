-- Phase 1 / S2: publication and player-media writes require a verified player.
-- Draft Quest pages remain available to authenticated guest accounts; publishing does not.
drop policy if exists "Players can create their own Quest pages" on public.ua_quest_pages;
create policy "Verified players publish their own Quest pages" on public.ua_quest_pages
  for insert to authenticated
  with check (
    creator_id = auth.uid()
    and (status <> 'published' or public.ua_is_verified_player())
  );

drop policy if exists "Creators can update their own Quest pages" on public.ua_quest_pages;
create policy "Creators update their own Quest pages with verified publication" on public.ua_quest_pages
  for update to authenticated
  using (creator_id = auth.uid())
  with check (
    creator_id = auth.uid()
    and (status <> 'published' or public.ua_is_verified_player())
  );

drop policy if exists "Players create their own updates" on public.player_posts;
create policy "Verified players publish their own updates" on public.player_posts
  for insert to authenticated
  with check (auth.uid() = author_id and public.ua_is_verified_player());

drop policy if exists "Players edit their own updates" on public.player_posts;
create policy "Verified players edit their own updates" on public.player_posts
  for update to authenticated
  using (auth.uid() = author_id)
  with check (auth.uid() = author_id and public.ua_is_verified_player());

drop policy if exists "Players upload their own player assets" on storage.objects;
create policy "Verified players upload their own player assets" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'player-assets'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.ua_is_verified_player()
  );

drop policy if exists "Players update their own player assets" on storage.objects;
create policy "Verified players update their own player assets" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'player-assets'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'player-assets'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.ua_is_verified_player()
  );
