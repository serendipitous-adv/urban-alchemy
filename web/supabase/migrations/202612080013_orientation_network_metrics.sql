-- Orientation frame: extensible node registry and privacy-preserving unique visitor counter.
-- A node is one registered network entity. Future modules can register their entities
-- here using node_type/source_type/source_id without changing the Orientation metric.

create table if not exists public.network_nodes (
  id uuid primary key default gen_random_uuid(),
  node_type text not null,
  source_type text,
  source_id text,
  created_at timestamptz not null default now(),
  constraint network_nodes_source_unique unique (source_type, source_id)
);

create index if not exists network_nodes_type_idx
  on public.network_nodes (node_type);

alter table public.network_nodes enable row level security;
revoke all on public.network_nodes from anon, authenticated;

-- Visitor identities are represented only by a keyed hash; raw IP addresses
-- are read transiently from trusted proxy headers and are never persisted.
create schema if not exists ua_private;
revoke all on schema ua_private from public, anon, authenticated;

create table if not exists ua_private.site_visit_salt (
  singleton boolean primary key default true check (singleton),
  secret bytea not null
);

-- Keep the visitor-hash secret inaccessible to API roles.
alter table ua_private.site_visit_salt enable row level security;
revoke all on ua_private.site_visit_salt from public, anon, authenticated;

insert into ua_private.site_visit_salt (singleton, secret)
values (true, gen_random_bytes(32))
on conflict (singleton) do nothing;

create table if not exists public.site_unique_visitors (
  visitor_hash bytea primary key,
  first_seen_at timestamptz not null default now()
);

alter table public.site_unique_visitors enable row level security;
revoke all on public.site_unique_visitors from public, anon, authenticated;

drop function if exists public.record_site_visit();

create or replace function public.record_site_visit(visitor_ip text)
returns void
language plpgsql
security definer
set search_path = public, ua_private, pg_temp
as $$
declare
  request_headers jsonb;
  candidate_ip text;
  normalized_ip inet;
  visitor_secret bytea;
begin
  request_headers := coalesce(nullif(current_setting('request.headers', true), '')::jsonb, '{}'::jsonb);
  candidate_ip := coalesce(
    nullif(trim(visitor_ip), ''),
    nullif(trim(request_headers ->> 'cf-connecting-ip'), ''),
    nullif(trim(split_part(coalesce(request_headers ->> 'x-forwarded-for', ''), ',', 1)), ''),
    nullif(trim(request_headers ->> 'x-real-ip'), '')
  );

  if candidate_ip is null then
    return;
  end if;

  begin
    normalized_ip := candidate_ip::inet;
  exception when invalid_text_representation then
    return;
  end;

  select secret into visitor_secret
  from ua_private.site_visit_salt
  where singleton = true;

  insert into public.site_unique_visitors (visitor_hash)
  values (hmac(normalized_ip::text, visitor_secret, 'sha256'))
  on conflict (visitor_hash) do nothing;
end;
$$;

revoke all on function public.record_site_visit(text) from public;
grant execute on function public.record_site_visit(text) to anon, authenticated;

-- PostgreSQL requires dropping the old table-returning signature before changing its columns.
drop function if exists public.get_world_metrics();

create or replace function public.get_world_metrics()
returns table (
  patch_count bigint,
  guild_count bigint,
  quest_count bigint,
  player_count bigint,
  node_count bigint,
  unique_visitor_count bigint
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  execute 'select count(*) from auth.users where email is not null and email_confirmed_at is not null' into player_count;

  if to_regclass('public.patches') is not null then
    execute 'select count(*) from public.patches' into patch_count;
  else
    patch_count := null;
  end if;

  if to_regclass('public.guilds') is not null then
    execute 'select count(*) from public.guilds' into guild_count;
  else
    guild_count := null;
  end if;

  if to_regclass('public.quests') is not null then
    execute 'select count(*) from public.quests' into quest_count;
  else
    quest_count := null;
  end if;

  select count(*) into node_count from public.network_nodes;
  select count(*) into unique_visitor_count from public.site_unique_visitors;

  return next;
end;
$$;

revoke all on function public.get_world_metrics() from public;
grant execute on function public.get_world_metrics() to anon, authenticated;
