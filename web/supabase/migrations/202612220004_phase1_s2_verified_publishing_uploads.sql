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

-- The legacy composition-based Quest publisher is optional in this
-- deployment: newer projects may use only ua_quest_pages. Harden the legacy
-- tables when present, but do not fail a clean/page-only database because the
-- retired public.quests or public.quest_versions relations are absent.
do $phase1_legacy_quest_policy$
begin
  if to_regclass('public.quests') is not null then
    execute 'drop policy if exists "Creators manage their own quests" on public.quests';
    execute $policy$
      create policy "Creators read their own quests" on public.quests
        for select to authenticated using (creator_id = auth.uid())
    $policy$;
    execute $policy$
      create policy "Verified players publish quests" on public.quests
        for insert to authenticated
        with check (
          creator_id = auth.uid()
          and status = 'published'
          and public.ua_is_verified_player()
        )
    $policy$;
    execute $policy$
      create policy "Verified players update their own quests" on public.quests
        for update to authenticated
        using (creator_id = auth.uid())
        with check (creator_id = auth.uid() and public.ua_is_verified_player())
    $policy$;
    execute $policy$
      create policy "Creators delete their own quests" on public.quests
        for delete to authenticated using (creator_id = auth.uid())
    $policy$;
  end if;

  if to_regclass('public.quests') is not null
     and to_regclass('public.quest_versions') is not null then
    execute 'drop policy if exists "Creators add versions to their quests" on public.quest_versions';
    execute $policy$
      create policy "Verified players add published quest versions" on public.quest_versions
        for insert to authenticated
        with check (
          created_by = auth.uid()
          and published_at is not null
          and public.ua_is_verified_player()
          and exists (
            select 1 from public.quests q
            where q.id = quest_id and q.creator_id = auth.uid()
          )
        )
    $policy$;
  end if;
end;
$phase1_legacy_quest_policy$;

-- Guild media is also a player upload surface; retain owner-folder checks and
-- add the same verified-player requirement for new and replaced objects.
drop policy if exists "Guild owners upload guild assets" on storage.objects;
create policy "Verified Guild owners upload guild assets"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'guild-assets'
    and (storage.foldername(name))[2] = auth.uid()::text
    and public.ua_is_guild_owner((storage.foldername(name))[1])
    and public.ua_is_verified_player()
  );

drop policy if exists "Guild owners update guild assets" on storage.objects;
create policy "Verified Guild owners update guild assets"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'guild-assets'
    and (storage.foldername(name))[2] = auth.uid()::text
    and public.ua_is_guild_owner((storage.foldername(name))[1])
  )
  with check (
    bucket_id = 'guild-assets'
    and (storage.foldername(name))[2] = auth.uid()::text
    and public.ua_is_guild_owner((storage.foldername(name))[1])
    and public.ua_is_verified_player()
  );

-- Retain the legacy avatars bucket's owner-folder restrictions while requiring
-- verified identity for writes there as well.
drop policy if exists "Players upload their own avatars" on storage.objects;
create policy "Verified players upload their own avatars"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.ua_is_verified_player()
  );

drop policy if exists "Players update their own avatars" on storage.objects;
create policy "Verified players update their own avatars"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.ua_is_verified_player()
  );
