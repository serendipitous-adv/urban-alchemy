-- Phase 1 security smoke test.
-- Run AFTER migrations 202612220001 through 202612220007.
-- Read-only, returns exactly ONE row and ONE cell. No DO block required.

with checks as (
  select
    (
      not has_table_privilege('anon', 'public.ua_quest_sidequest_suggestions', 'SELECT')
      and not has_table_privilege('anon', 'public.ua_quest_sidequest_suggestions', 'INSERT')
      and not has_table_privilege('anon', 'public.ua_quest_sidequest_suggestions', 'UPDATE')
      and not has_table_privilege('anon', 'public.ua_quest_sidequest_suggestions', 'DELETE')
      and not has_table_privilege('anon', 'public.ua_quest_sidequest_suggestions', 'TRUNCATE')
      and not has_table_privilege('anon', 'public.ua_quest_sidequest_suggestions', 'REFERENCES')
      and not has_table_privilege('anon', 'public.ua_quest_sidequest_suggestions', 'TRIGGER')
      and has_table_privilege('authenticated', 'public.ua_quest_sidequest_suggestions', 'SELECT')
      and has_table_privilege('authenticated', 'public.ua_quest_sidequest_suggestions', 'INSERT')
      and not has_table_privilege('authenticated', 'public.ua_quest_sidequest_suggestions', 'UPDATE')
      and not has_table_privilege('authenticated', 'public.ua_quest_sidequest_suggestions', 'DELETE')
      and not has_table_privilege('authenticated', 'public.ua_quest_sidequest_suggestions', 'TRUNCATE')
      and not has_table_privilege('authenticated', 'public.ua_quest_sidequest_suggestions', 'REFERENCES')
      and not has_table_privilege('authenticated', 'public.ua_quest_sidequest_suggestions', 'TRIGGER')
      and has_function_privilege('authenticated', 'public.ua_review_quest_sidequest(uuid,text)', 'EXECUTE')
      and not has_function_privilege('anon', 'public.ua_review_quest_sidequest(uuid,text)', 'EXECUTE')
      and has_function_privilege('authenticated', 'public.ua_update_quest_sidequest(uuid,text,text)', 'EXECUTE')
      and not has_function_privilege('anon', 'public.ua_update_quest_sidequest(uuid,text,text)', 'EXECUTE')
    ) as c1_sidequest_security,
    (
      not has_table_privilege('authenticated', 'public.group_conversations', 'INSERT')
      and not has_column_privilege('authenticated', 'public.group_conversation_members', 'role', 'UPDATE')
      and not has_column_privilege('authenticated', 'public.group_conversation_members', 'user_id', 'INSERT')
      and has_column_privilege('authenticated', 'public.group_conversation_members', 'last_read_at', 'UPDATE')
      and has_function_privilege('authenticated', 'public.ua_create_group_conversation(text,uuid[])', 'EXECUTE')
      and not has_function_privilege('anon', 'public.ua_create_group_conversation(text,uuid[])', 'EXECUTE')
      and not has_function_privilege('authenticated', 'public.is_group_conversation_creator(uuid,uuid)', 'EXECUTE')
    ) as s1_group_membership_security,
    (
      to_regprocedure('public.record_site_visit(text)') is null
      and to_regprocedure('public.record_site_visit()') is not null
    ) as s3_visitor_metrics_security,
    (
      exists (select 1 from pg_policies where schemaname='public' and tablename='ua_quest_pages' and policyname='Verified players publish their own Quest pages')
      and exists (select 1 from pg_policies where schemaname='public' and tablename='player_posts' and policyname='Verified players publish their own updates')
      and exists (select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='Verified players upload their own player assets')
      and exists (select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='Verified Guild owners upload guild assets')
      and exists (select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='Verified players upload their own avatars')
      and (
        to_regclass('public.quests') is null
        or (
          exists (select 1 from pg_policies where schemaname='public' and tablename='quests' and policyname='Verified players publish quests')
          and (
            to_regclass('public.quest_versions') is null
            or exists (select 1 from pg_policies where schemaname='public' and tablename='quest_versions' and policyname='Verified players add published quest versions')
          )
        )
      )
    ) as s2_verified_publishing_security,
    exists (
      select 1 from pg_catalog.pg_trigger t
      join pg_catalog.pg_class c on c.oid=t.tgrelid
      join pg_catalog.pg_namespace n on n.oid=c.relnamespace
      where n.nspname='public' and c.relname='platform_notifications'
        and t.tgname='ua_platform_notification_flood_guard' and not t.tgisinternal
    ) as s4_notification_flood_guard,
    (
      exists (select 1 from ua_private.platform_recipients where recipient_key='problem_reports')
      and not has_table_privilege('authenticated', 'ua_private.platform_recipients', 'SELECT')
      and not has_table_privilege('anon', 'ua_private.platform_recipients', 'SELECT')
    ) as s5_private_report_routing,
    (
      coalesce((select relrowsecurity from pg_catalog.pg_class where oid=pg_catalog.to_regclass('realtime.messages')), false)
      and exists (select 1 from pg_policies where schemaname='realtime' and tablename='messages' and policyname='Group members can read typing presence')
      and exists (select 1 from pg_policies where schemaname='realtime' and tablename='messages' and policyname='Group members can publish typing presence')
    ) as s7_private_typing_presence
)
select jsonb_pretty(jsonb_build_object(
  'overall_pass',
    c1_sidequest_security and s1_group_membership_security and s3_visitor_metrics_security
    and s2_verified_publishing_security and s4_notification_flood_guard
    and s5_private_report_routing and s7_private_typing_presence,
  'c1_sidequest_security', c1_sidequest_security,
  's1_group_membership_security', s1_group_membership_security,
  's2_verified_publishing_security', s2_verified_publishing_security,
  's3_visitor_metrics_security', s3_visitor_metrics_security,
  's4_notification_flood_guard', s4_notification_flood_guard,
  's5_private_report_routing', s5_private_report_routing,
  's7_private_typing_presence', s7_private_typing_presence
)) as phase1_security_verification
from checks;
