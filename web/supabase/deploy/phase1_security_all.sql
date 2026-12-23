-- Urban Alchemy — Phase 1 critical security deployment
-- Combines migrations 202612220001 through 202612220007 in their required order.
-- Apply once in the Supabase SQL Editor for the project's production database.
--
-- IMPORTANT:
-- 1. Review the PR and back up the database before running this script.
-- 2. This script is atomic: if any migration fails, all database changes roll back.
-- 3. Migration 006 intentionally aborts if the existing @serendipity recipient
--    cannot be resolved to exactly one account. Resolve that condition before retrying.
-- 4. S6 (profile-cover CSS injection) is an application-code fix; no SQL is needed.
-- 5. After success, run web/supabase/tests/phase1_security_smoke.sql separately.
-- 6. In Supabase Realtime settings, disable public channel access so private-channel
--    authorization for group typing presence is enforced.
--
-- Source migrations remain individually versioned under web/supabase/migrations/.
--
begin;

-- =====================================================================
-- web/supabase/migrations/202612220001_phase1_c1_sidequest_review_security.sql
-- =====================================================================

-- Phase 1 / C1: make side-quest review a creator-only, verified-player operation.
-- Status transitions are possible only through the locked, narrowly scoped RPC.
revoke update, delete on table public.ua_quest_sidequest_suggestions from public, anon, authenticated;
grant select, insert on table public.ua_quest_sidequest_suggestions to authenticated;

create or replace function public.ua_review_quest_sidequest(
  p_suggestion_id uuid,
  p_decision text
) returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_creator uuid;
  v_status text;
begin
  if auth.uid() is null or not public.ua_is_verified_player() then
    raise exception 'A verified email-linked player account is required to review side quests.';
  end if;

  if p_decision not in ('approved','rejected') then
    raise exception 'Choose approve or reject.';
  end if;

  -- Lock the suggestion while authorizing and applying the transition so two
  -- concurrent requests cannot both act on a stale pending state.
  select q.creator_id, s.status
    into v_creator, v_status
  from public.ua_quest_sidequest_suggestions s
  join public.ua_quest_pages q on q.id = s.quest_id
  where s.id = p_suggestion_id
  for update of s;

  if not found or v_status <> 'pending' then
    raise exception 'This side-quest suggestion is no longer pending.';
  end if;

  if v_creator is distinct from auth.uid() then
    raise exception 'Only the owning Quest creator can review this suggestion.';
  end if;

  update public.ua_quest_sidequest_suggestions
  set status = p_decision,
      reviewed_by = auth.uid(),
      reviewed_at = now()
  where id = p_suggestion_id
    and status = 'pending';

  if not found then
    raise exception 'This side-quest suggestion has already been reviewed.';
  end if;
end;
$function$;

revoke all on function public.ua_review_quest_sidequest(uuid,text) from public, anon;
grant execute on function public.ua_review_quest_sidequest(uuid,text) to authenticated;

-- Editing an approved side quest is also a publication operation. Keep it behind
-- the same verified creator boundary rather than leaving a SECURITY DEFINER bypass.
create or replace function public.ua_update_quest_sidequest(
  p_suggestion_id uuid,
  p_name text,
  p_description text
) returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_creator uuid;
begin
  if auth.uid() is null or not public.ua_is_verified_player() then
    raise exception 'A verified email-linked player account is required to edit a published side quest.';
  end if;

  if char_length(trim(coalesce(p_name, ''))) not between 2 and 100 then
    raise exception 'Side quest names must be between 2 and 100 characters.';
  end if;

  if char_length(trim(coalesce(p_description, ''))) not between 5 and 1200 then
    raise exception 'Side quest descriptions must be between 5 and 1200 characters.';
  end if;

  select q.creator_id into v_creator
  from public.ua_quest_sidequest_suggestions s
  join public.ua_quest_pages q on q.id = s.quest_id
  where s.id = p_suggestion_id and s.status = 'approved';

  if v_creator is distinct from auth.uid() then
    raise exception 'Only the owning Quest creator can edit an accepted side quest.';
  end if;

  update public.ua_quest_sidequest_suggestions
  set name = trim(p_name),
      description = trim(p_description),
      body = trim(p_description)
  where id = p_suggestion_id and status = 'approved';
end;
$function$;

revoke all on function public.ua_update_quest_sidequest(uuid,text,text) from public, anon;
grant execute on function public.ua_update_quest_sidequest(uuid,text,text) to authenticated;


-- =====================================================================
-- web/supabase/migrations/202612220002_phase1_s1_group_membership_security.sql
-- =====================================================================

-- Phase 1 / S1: group membership is created by a trusted, verified-player RPC.
-- API clients may read their own groups but cannot add themselves to arbitrary groups.
drop policy if exists "Verified players can create groups" on public.group_conversations;
revoke insert, update, delete on public.group_conversations from public, anon, authenticated;
grant select on public.group_conversations to authenticated;

drop policy if exists "Creator can add initial group members" on public.group_conversation_members;
revoke insert, delete on public.group_conversation_members from public, anon, authenticated;
revoke update on public.group_conversation_members from public, anon, authenticated;
grant select on public.group_conversation_members to authenticated;
grant update (last_read_at) on public.group_conversation_members to authenticated;

-- Do not expose creator or membership probes for arbitrary user IDs.
revoke all on function public.is_group_conversation_creator(uuid,uuid) from public, anon, authenticated;
create or replace function public.is_group_conversation_member(
  target_conversation_id uuid,
  target_user_id uuid default auth.uid()
) returns boolean
language sql stable security definer
set search_path = ''
as $$
  select target_user_id = auth.uid()
    and exists (
      select 1 from public.group_conversation_members m
      where m.conversation_id = target_conversation_id
        and m.user_id = auth.uid()
    );
$$;
revoke all on function public.is_group_conversation_member(uuid,uuid) from public, anon;
grant execute on function public.is_group_conversation_member(uuid,uuid) to authenticated;

create or replace function public.ua_create_group_conversation(
  p_name text,
  p_member_ids uuid[]
) returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_creator uuid := auth.uid();
  v_group_id uuid;
  v_requested_count integer;
  v_valid_count integer;
begin
  if v_creator is null or not public.ua_is_verified_player() then
    raise exception 'A verified email-linked player account is required to create a group.';
  end if;

  if char_length(trim(coalesce(p_name, ''))) > 80 then
    raise exception 'Group names must be 80 characters or fewer.';
  end if;

  select count(*) into v_requested_count
  from (select distinct member_id
        from unnest(coalesce(p_member_ids, '{}'::uuid[])) as ids(member_id)
        where member_id is not null and member_id <> v_creator) requested;

  if v_requested_count < 1 or v_requested_count > 49 then
    raise exception 'Choose between 1 and 49 other verified players.';
  end if;

  select count(*) into v_valid_count
  from (
    select distinct member_id
    from unnest(coalesce(p_member_ids, '{}'::uuid[])) as ids(member_id)
    where member_id is not null and member_id <> v_creator
  ) requested
  join auth.users u on u.id = requested.member_id
  where u.email is not null
    and u.email_confirmed_at is not null
    and coalesce(u.is_anonymous, false) = false;

  if v_valid_count <> v_requested_count then
    raise exception 'Every group member must be a registered, verified player.';
  end if;

  insert into public.group_conversations(name, created_by)
  values (coalesce(nullif(trim(p_name), ''), 'New group'), v_creator)
  returning id into v_group_id;

  insert into public.group_conversation_members(conversation_id, user_id, role)
  values (v_group_id, v_creator, 'owner');

  insert into public.group_conversation_members(conversation_id, user_id, role)
  select v_group_id, member_id, 'member'
  from (
    select distinct member_id
    from unnest(coalesce(p_member_ids, '{}'::uuid[])) as ids(member_id)
    where member_id is not null and member_id <> v_creator
  ) requested;

  return v_group_id;
end;
$function$;

revoke all on function public.ua_create_group_conversation(text,uuid[]) from public, anon;
grant execute on function public.ua_create_group_conversation(text,uuid[]) to authenticated;

drop policy if exists "Members can send group messages" on public.group_messages;
create policy "Members can send group messages" on public.group_messages
  for insert to authenticated
  with check (
    sender_id = auth.uid()
    and public.ua_is_verified_player()
    and public.is_group_conversation_member(conversation_id)
  );


-- =====================================================================
-- web/supabase/migrations/202612220003_phase1_s3_visitor_metrics_security.sql
-- =====================================================================

-- Phase 1 / S3: never accept a visitor identity from an untrusted client parameter.
-- Cloudflare's edge overwrites CF-Connecting-IP; if that trusted header is absent,
-- do not record a visit rather than falling back to client-supplied forwarding headers.
drop function if exists public.record_site_visit(text);

create or replace function public.record_site_visit()
returns void
language plpgsql
security definer
set search_path = public, ua_private, extensions, pg_temp
as $function$
declare
  request_headers jsonb;
  trusted_ip text;
  normalized_ip inet;
  visitor_secret bytea;
begin
  request_headers := coalesce(
    nullif(current_setting('request.headers', true), '')::jsonb,
    '{}'::jsonb
  );

  trusted_ip := nullif(trim(request_headers ->> 'cf-connecting-ip'), '');
  if trusted_ip is null then
    return;
  end if;

  begin
    normalized_ip := trusted_ip::inet;
  exception when invalid_text_representation then
    return;
  end;

  select secret into visitor_secret
  from ua_private.site_visit_salt
  where singleton = true;

  if visitor_secret is null then
    raise exception 'Visitor metric hashing is not configured.';
  end if;

  insert into public.site_unique_visitors(visitor_hash)
  values (hmac(normalized_ip::text, visitor_secret, 'sha256'))
  on conflict (visitor_hash) do nothing;
end;
$function$;

revoke all on function public.record_site_visit() from public;
grant execute on function public.record_site_visit() to anon, authenticated;


-- =====================================================================
-- web/supabase/migrations/202612220004_phase1_s2_verified_publishing_uploads.sql
-- =====================================================================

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


-- =====================================================================
-- web/supabase/migrations/202612220005_phase1_s4_notification_flood_protection.sql
-- =====================================================================

-- Phase 1 / S4: apply notification throttling inside PostgreSQL so every
-- notification source (including SECURITY DEFINER triggers) shares one guard.
create index if not exists platform_notifications_rate_guard_idx
  on public.platform_notifications(user_id, event_type, actor_id, created_at desc);

create or replace function public.ua_guard_notification_flood()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_recent_count integer;
  v_duplicate_exists boolean;
begin
  if new.user_id is null then
    return null;
  end if;

  -- Serialize writes for a recipient so concurrent notification sources cannot
  -- all pass the same per-recipient rate check.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(new.user_id::text, 0)
  );

  select count(*) into v_recent_count
  from public.platform_notifications n
  where n.user_id = new.user_id
    and n.created_at > now() - interval '10 minutes';

  if v_recent_count >= 40 then
    return null;
  end if;

  -- Collapse rapid repeats from the same actor and event family. Underlying
  -- messages/follows/proposals still persist; only redundant inbox rows drop.
  select exists (
    select 1
    from public.platform_notifications n
    where n.user_id = new.user_id
      and n.event_type = new.event_type
      and n.actor_id is not distinct from new.actor_id
      and n.created_at > now() - interval '30 seconds'
  ) into v_duplicate_exists;

  if v_duplicate_exists then
    return null;
  end if;

  return new;
end;
$function$;

revoke all on function public.ua_guard_notification_flood() from public, anon, authenticated;
drop trigger if exists ua_platform_notification_flood_guard on public.platform_notifications;
create trigger ua_platform_notification_flood_guard
  before insert on public.platform_notifications
  for each row execute function public.ua_guard_notification_flood();


-- =====================================================================
-- web/supabase/migrations/202612220006_phase1_s5_problem_report_routing_security.sql
-- =====================================================================

-- Phase 1 / S5: pin the problem-report recipient to an immutable private UUID.
-- Resolve the existing @serendipity account once; fail closed if it is not unique.
create table if not exists ua_private.platform_recipients (
  recipient_key text primary key,
  user_id uuid not null references auth.users(id) on delete restrict
);
alter table ua_private.platform_recipients enable row level security;
revoke all on schema ua_private from public, anon, authenticated;
revoke all on table ua_private.platform_recipients from public, anon, authenticated;

do $pin_problem_report_recipient$
declare
  v_count integer;
  v_recipient uuid;
begin
  -- Preserve the first pinned destination on reapplication, even if the public
  -- handle is later changed.
  select user_id into v_recipient
  from ua_private.platform_recipients
  where recipient_key = 'problem_reports';

  if v_recipient is null then
    select count(*) into v_count
    from public.profiles
    where lower(handle) = 'serendipity';

    select id into v_recipient
    from public.profiles
    where lower(handle) = 'serendipity'
    limit 1;

    if v_count <> 1 or v_recipient is null then
      raise exception 'Cannot secure problem-report routing: exactly one @serendipity profile must exist before this migration is applied.';
    end if;

    insert into ua_private.platform_recipients(recipient_key, user_id)
    values ('problem_reports', v_recipient)
    on conflict (recipient_key) do nothing;
  end if;
end;
$pin_problem_report_recipient$;

create or replace function public.ua_submit_problem_report(
  p_summary text,
  p_details text default null,
  p_error_kind text default null,
  p_error_message text default null,
  p_route text default null,
  p_occurred_at timestamptz default null
) returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_sender uuid := auth.uid();
  v_recipient uuid;
  v_recent_count integer;
  v_body text;
  v_message_id uuid;
begin
  if v_sender is null then
    raise exception 'A player session is required to submit a problem report.';
  end if;

  if length(trim(coalesce(p_summary, ''))) not between 1 and 160 then
    raise exception 'Problem report summary must contain 1–160 characters.';
  end if;

  select user_id into v_recipient
  from ua_private.platform_recipients
  where recipient_key = 'problem_reports';

  if v_recipient is null then
    raise exception 'The problem report inbox is not configured.';
  end if;

  if v_recipient = v_sender then
    raise exception 'The problem report inbox cannot receive a report from its owner account.';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_sender::text, 1));

  select count(*) into v_recent_count
  from public.direct_messages
  where sender_id = v_sender
    and recipient_id = v_recipient
    and body like '[UA PROBLEM REPORT]%'
    and created_at > now() - interval '10 minutes';

  if v_recent_count >= 5 then
    raise exception 'Too many reports were sent recently. Please wait a few minutes and try again.';
  end if;

  v_body := concat_ws(pg_catalog.chr(10),
    '[UA PROBLEM REPORT]',
    'Summary: ' || left(trim(p_summary), 160),
    case when nullif(trim(coalesce(p_details, '')), '') is not null then 'Player notes: ' || left(trim(p_details), 1000) end,
    'Area: ' || left(coalesce(nullif(trim(p_route), ''), 'Unknown'), 180),
    'Category: ' || left(coalesce(nullif(trim(p_error_kind), ''), 'PLAYER SUBMITTED'), 60),
    case when nullif(trim(coalesce(p_error_message, '')), '') is not null then 'Technical detail: ' || left(trim(p_error_message), 240) end,
    'Occurred: ' || coalesce(p_occurred_at::text, now()::text)
  );

  insert into public.direct_messages(sender_id, recipient_id, body)
  values (v_sender, v_recipient, left(v_body, 4000))
  returning id into v_message_id;

  return v_message_id;
end;
$function$;

revoke all on function public.ua_submit_problem_report(text,text,text,text,text,timestamptz) from public, anon;
grant execute on function public.ua_submit_problem_report(text,text,text,text,text,timestamptz) to authenticated;


-- =====================================================================
-- web/supabase/migrations/202612220007_phase1_s7_group_typing_presence_security.sql
-- =====================================================================

-- Supabase owns this system table; assert that its built-in RLS protection is
-- active instead of attempting to alter the Realtime-managed table.
do $realtime_rls_check$
begin
  if not coalesce((
    select c.relrowsecurity
    from pg_catalog.pg_class c
    where c.oid = pg_catalog.to_regclass('realtime.messages')
  ), false) then
    raise exception 'Realtime message RLS must be enabled before securing typing presence.';
  end if;
end;
$realtime_rls_check$;

-- Phase 1 / S7: private group typing-presence channels authorize only
-- authenticated members of the group named by the channel topic.

drop policy if exists "Group members can read typing presence" on realtime.messages;
create policy "Group members can read typing presence"
  on realtime.messages for select to authenticated
  using (
    extension = 'presence'
    and case
      when realtime.topic() ~ '^group-typing:[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
      then public.is_group_conversation_member(substring(realtime.topic() from 14)::uuid)
      else false
    end
  );

drop policy if exists "Group members can publish typing presence" on realtime.messages;
create policy "Group members can publish typing presence"
  on realtime.messages for insert to authenticated
  with check (
    extension = 'presence'
    and case
      when realtime.topic() ~ '^group-typing:[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
      then public.is_group_conversation_member(substring(realtime.topic() from 14)::uuid)
      else false
    end
  );


-- All seven database migrations completed successfully.
commit;
