-- Phase 2 database-integrity preflight.
-- READ ONLY. Run in the Supabase SQL Editor before changing migration history.
-- The page-based Quest schema is canonical. Legacy semantic/primitive tables
-- are inventoried only; this script does not treat them as required or modify them.
-- Returns one row / one cell for easy copying into the audit.

select jsonb_pretty(jsonb_build_object(
  'migration_history',
    jsonb_build_object(
      'present', to_regclass('supabase_migrations.schema_migrations') is not null,
      'columns', coalesce((
        select jsonb_agg(jsonb_build_object('column', column_name, 'data_type', data_type) order by ordinal_position)
        from information_schema.columns
        where table_schema = 'supabase_migrations' and table_name = 'schema_migrations'
      ), '[]'::jsonb),
      'relevant_applied_versions',
        case when to_regclass('supabase_migrations.schema_migrations') is not null
          then query_to_xml(
            $history$
              select version from supabase_migrations.schema_migrations
              where version in (
                '202612110001','202612120001','202612120002','202612130001',
                '202612140001','202612140002','202612150004','202612150005',
                '202612150006','202612160001','202612160002','202612160003',
                '202612160004','202612160005','202612170006','202612170007',
                '202612170008','202612170009','202612170010'
              ) order by version
            $history$, false, true, ''
          )::text
          else null end
    ),
  'canonical_page_quest_schema',
    jsonb_build_object(
      'tables', coalesce((
        select jsonb_agg(jsonb_build_object(
          'table', c.relname,
          'rls_enabled', c.relrowsecurity,
          'rls_forced', c.relforcerowsecurity,
          'row_estimate', greatest(c.reltuples, 0)::bigint
        ) order by c.relname)
        from pg_class c
        join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relkind = 'r'
          and (c.relname = 'ua_quest_pages' or c.relname like 'ua_quest_%')
      ), '[]'::jsonb),
      'columns', coalesce((
        select jsonb_object_agg(t.table_name, t.columns)
        from (
          select table_name, jsonb_agg(jsonb_build_object(
            'column', column_name, 'type', data_type, 'nullable', is_nullable
          ) order by ordinal_position) as columns
          from information_schema.columns
          where table_schema = 'public'
            and (table_name = 'ua_quest_pages' or table_name like 'ua_quest_%')
          group by table_name
        ) t
      ), '{}'::jsonb),
      'policies', coalesce((
        select jsonb_agg(jsonb_build_object(
          'table', tablename, 'policy', policyname, 'command', cmd,
          'roles', roles, 'using', qual, 'with_check', with_check
        ) order by tablename, policyname)
        from pg_policies
        where schemaname = 'public'
          and (tablename = 'ua_quest_pages' or tablename like 'ua_quest_%')
      ), '[]'::jsonb)
    ),
  'legacy_quest_inventory_only',
    coalesce((
      select jsonb_agg(jsonb_build_object(
        'table', c.relname,
        'rls_enabled', c.relrowsecurity,
        'row_estimate', greatest(c.reltuples, 0)::bigint
      ) order by c.relname)
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r'
        and c.relname in (
          'quest_primitives','quest_patterns','quest_vocabulary',
          'quest_primitive_proposals','quests','quest_versions'
        )
    ), '[]'::jsonb)
)) as database_integrity_preflight;
