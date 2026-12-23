-- Phase 1 security smoke test.
-- Run AFTER migrations 202612220001 through 202612220007.
-- This is read-only: it raises an exception if an expected security boundary is missing.

do $phase1_security_smoke$
begin
  -- C1: suggestion rows cannot be approved or edited directly by API roles.
  if has_table_privilege('anon', 'public.ua_quest_sidequest_suggestions', 'SELECT')
     or has_table_privilege('anon', 'public.ua_quest_sidequest_suggestions', 'INSERT')
     or has_table_privilege('anon', 'public.ua_quest_sidequest_suggestions', 'UPDATE')
     or has_table_privilege('anon', 'public.ua_quest_sidequest_suggestions', 'DELETE')
     or has_table_privilege('anon', 'public.ua_quest_sidequest_suggestions', 'TRUNCATE')
     or has_table_privilege('anon', 'public.ua_quest_sidequest_suggestions', 'REFERENCES')
     or has_table_privilege('anon', 'public.ua_quest_sidequest_suggestions', 'TRIGGER')
     or not has_table_privilege('authenticated', 'public.ua_quest_sidequest_suggestions', 'SELECT')
     or not has_table_privilege('authenticated', 'public.ua_quest_sidequest_suggestions', 'INSERT')
     or has_table_privilege('authenticated', 'public.ua_quest_sidequest_suggestions', 'UPDATE')
     or has_table_privilege('authenticated', 'public.ua_quest_sidequest_suggestions', 'DELETE')
     or has_table_privilege('authenticated', 'public.ua_quest_sidequest_suggestions', 'TRUNCATE')
     or has_table_privilege('authenticated', 'public.ua_quest_sidequest_suggestions', 'REFERENCES')
     or has_table_privilege('authenticated', 'public.ua_quest_sidequest_suggestions', 'TRIGGER') then
    raise exception 'C1 failed: authenticated clients can directly mutate side-quest suggestions.';
  end if;
  if not has_function_privilege('authenticated', 'public.ua_review_quest_sidequest(uuid,text)', 'EXECUTE')
     or has_function_privilege('anon', 'public.ua_review_quest_sidequest(uuid,text)', 'EXECUTE')
     or not has_function_privilege('authenticated', 'public.ua_update_quest_sidequest(uuid,text,text)', 'EXECUTE')
     or has_function_privilege('anon', 'public.ua_update_quest_sidequest(uuid,text,text)', 'EXECUTE') then
    raise exception 'C1 failed: side-quest review RPC grants are incorrect.';
  end if;

  -- S1: clients cannot create conversations or add themselves to memberships.
  if has_table_privilege('authenticated', 'public.group_conversations', 'INSERT')
     or has_column_privilege('authenticated', 'public.group_conversation_members', 'role', 'UPDATE')
     or has_column_privilege('authenticated', 'public.group_conversation_members', 'user_id', 'INSERT') then
    raise exception 'S1 failed: direct group creation or membership mutation is still granted.';
  end if;
  if not has_column_privilege('authenticated', 'public.group_conversation_members', 'last_read_at', 'UPDATE') then
    raise exception 'S1 failed: own group read-state updates were unintentionally removed.';
  end if;
  if not has_function_privilege('authenticated', 'public.ua_create_group_conversation(text,uuid[])', 'EXECUTE')
     or has_function_privilege('anon', 'public.ua_create_group_conversation(text,uuid[])', 'EXECUTE')
     or has_function_privilege('authenticated', 'public.is_group_conversation_creator(uuid,uuid)', 'EXECUTE') then
    raise exception 'S1 failed: group creation RPC grants are incorrect.';
  end if;

  -- S3: the legacy caller-supplied visitor IP signature must be gone.
  if to_regprocedure('public.record_site_visit(text)') is not null
     or to_regprocedure('public.record_site_visit()') is null then
    raise exception 'S3 failed: visitor metrics RPC signature is not hardened.';
  end if;

  -- S2: publication and all user-media buckets require verified-player policies.
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'ua_quest_pages' and policyname = 'Verified players publish their own Quest pages')
     or not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'player_posts' and policyname = 'Verified players publish their own updates')
     or not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'Verified players upload their own player assets')
     or not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'Verified Guild owners upload guild assets')
     or not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'Verified players upload their own avatars') then
    raise exception 'S2 failed: one or more active Quest/player-media publishing policies are missing.';
  end if;

  -- Legacy composition tables are optional after the Quest pages transition.
  if to_regclass('public.quests') is not null then
    if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'quests' and policyname = 'Verified players publish quests') then
      raise exception 'S2 failed: legacy Quest publication policy is missing.';
    end if;
    if to_regclass('public.quest_versions') is not null
       and not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'quest_versions' and policyname = 'Verified players add published quest versions') then
      raise exception 'S2 failed: legacy Quest version publication policy is missing.';
    end if;
  end if;

  -- S4: every platform notification insert must pass through the database guard.
  if not exists (
    select 1
    from pg_catalog.pg_trigger t
    join pg_catalog.pg_class c on c.oid = t.tgrelid
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname = 'platform_notifications'
      and t.tgname = 'ua_platform_notification_flood_guard'
      and not t.tgisinternal
  ) then
    raise exception 'S4 failed: notification flood guard trigger is missing.';
  end if;

  -- S5: the private report destination must be pinned and unavailable to API roles.
  if not exists (
    select 1 from ua_private.platform_recipients
    where recipient_key = 'problem_reports'
  ) then
    raise exception 'S5 failed: the problem-report recipient is not pinned.';
  end if;
  if has_table_privilege('authenticated', 'ua_private.platform_recipients', 'SELECT')
     or has_table_privilege('anon', 'ua_private.platform_recipients', 'SELECT') then
    raise exception 'S5 failed: API roles can read the private report-routing table.';
  end if;

  -- S7: Supabase-managed Realtime RLS and both presence policies must be active.
  if not coalesce((
    select relrowsecurity from pg_catalog.pg_class
    where oid = pg_catalog.to_regclass('realtime.messages')
  ), false)
     or not exists (select 1 from pg_policies where schemaname = 'realtime' and tablename = 'messages' and policyname = 'Group members can read typing presence')
     or not exists (select 1 from pg_policies where schemaname = 'realtime' and tablename = 'messages' and policyname = 'Group members can publish typing presence') then
    raise exception 'S7 failed: private group typing presence policies or Realtime RLS are missing.';
  end if;
end;
$phase1_security_smoke$;


-- Compact, one-cell result for the Supabase SQL Editor.
select jsonb_pretty(jsonb_build_object(
  'sidequest_authenticated_privileges', (
    select coalesce(jsonb_agg(privilege_type order by privilege_type), '[]'::jsonb)
    from information_schema.role_table_grants
    where table_schema = 'public'
      and table_name = 'ua_quest_sidequest_suggestions'
      and grantee = 'authenticated'
  ),
  'sidequest_anon_privileges', (
    select coalesce(jsonb_agg(privilege_type order by privilege_type), '[]'::jsonb)
    from information_schema.role_table_grants
    where table_schema = 'public'
      and table_name = 'ua_quest_sidequest_suggestions'
      and grantee = 'anon'
  ),
  'group_creation_rpc_executable', has_function_privilege('authenticated', 'public.ua_create_group_conversation(text,uuid[])', 'EXECUTE'),
  'visitor_rpc_has_no_argument_signature', to_regprocedure('public.record_site_visit()') is not null,
  'notification_flood_guard_installed', exists (
    select 1 from pg_catalog.pg_trigger t
    join pg_catalog.pg_class c on c.oid=t.tgrelid
    join pg_catalog.pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public' and c.relname='platform_notifications'
      and t.tgname='ua_platform_notification_flood_guard' and not t.tgisinternal
  ),
  'problem_report_recipient_pinned', exists (
    select 1 from ua_private.platform_recipients where recipient_key='problem_reports'
  ),
  'typing_presence_policies_installed', (
    select count(*) = 2 from pg_policies
    where schemaname='realtime' and tablename='messages'
      and policyname in ('Group members can read typing presence','Group members can publish typing presence')
  )
)) as phase1_security_verification;
