-- Phase 2 database-integrity preflight.
-- READ ONLY. Run in the Supabase SQL Editor before changing migration history.
-- Returns one row / one cell so the result is easy to copy back into the audit.

select jsonb_pretty(jsonb_build_object(
  'migration_history_table',
    jsonb_build_object(
      'present', to_regclass('supabase_migrations.schema_migrations') is not null,
      'columns', coalesce((
        select jsonb_agg(jsonb_build_object(
          'column', column_name,
          'data_type', data_type
        ) order by ordinal_position)
        from information_schema.columns
        where table_schema = 'supabase_migrations'
          and table_name = 'schema_migrations'
      ), '[]'::jsonb),
      'relevant_applied_versions',
        case
          when to_regclass('supabase_migrations.schema_migrations') is not null
          then query_to_xml(
            $history$
              select version
              from supabase_migrations.schema_migrations
              where version in (
                '202612110001',
                '202612120002',
                '202612160001',
                '202612160002',
                '202612170006'
              )
              order by version
            $history$,
            false, true, ''
          )::text
          else null
        end
    ),
  'quest_primitive_proposals',
    jsonb_build_object(
      'present', to_regclass('public.quest_primitive_proposals') is not null,
      'columns', coalesce((
        select jsonb_agg(jsonb_build_object(
          'column', c.column_name,
          'data_type', c.data_type,
          'is_nullable', c.is_nullable,
          'column_default', c.column_default
        ) order by c.ordinal_position)
        from information_schema.columns c
        where c.table_schema = 'public'
          and c.table_name = 'quest_primitive_proposals'
      ), '[]'::jsonb),
      'constraints', coalesce((
        select jsonb_agg(jsonb_build_object(
          'name', con.conname,
          'definition', pg_get_constraintdef(con.oid)
        ) order by con.conname)
        from pg_constraint con
        where con.conrelid = to_regclass('public.quest_primitive_proposals')
      ), '[]'::jsonb),
      'indexes', coalesce((
        select jsonb_agg(indexdef order by indexname)
        from pg_indexes
        where schemaname = 'public'
          and tablename = 'quest_primitive_proposals'
      ), '[]'::jsonb),
      'rls_enabled', coalesce((
        select relrowsecurity
        from pg_class
        where oid = to_regclass('public.quest_primitive_proposals')
      ), false)
    ),
  'key_table_rls',
    coalesce((
      select jsonb_agg(jsonb_build_object(
        'table', c.relname,
        'rls_enabled', c.relrowsecurity,
        'rls_forced', c.relforcerowsecurity
      ) order by c.relname)
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public'
        and c.relkind = 'r'
        and c.relname in (
          'quest_primitives',
          'quest_patterns',
          'quest_vocabulary',
          'quest_primitive_proposals',
          'quests',
          'quest_versions',
          'ua_quest_pages',
          'ua_quest_sidequest_suggestions',
          'ua_quest_party_lobbies',
          'ua_quest_party_members'
        )
    ), '[]'::jsonb),
  'key_table_columns',
    coalesce((
      select jsonb_object_agg(t.table_name, t.columns)
      from (
        select c.table_name,
          jsonb_agg(c.column_name order by c.ordinal_position) as columns
        from information_schema.columns c
        where c.table_schema = 'public'
          and c.table_name in (
            'quests',
            'quest_versions',
            'ua_quest_pages',
            'ua_quest_sidequest_suggestions'
          )
        group by c.table_name
      ) t
    ), '{}'::jsonb)
)) as database_integrity_preflight;
