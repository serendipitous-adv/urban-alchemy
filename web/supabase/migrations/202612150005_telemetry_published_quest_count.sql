-- Count the Quest pages players can actually discover in the current Quests console.
-- The active Quest experience reads public.ua_quest_pages; public.quests belongs
-- to the retired legacy quest engine and must not drive the world-facing metric.

create or replace function public.get_world_metrics()
returns table (
  patch_count bigint,
  guild_count bigint,
  quest_count bigint,
  player_count bigint,
  node_count bigint,
  unique_visitor_count bigint,
  patch_additions_24h bigint,
  guild_additions_24h bigint,
  quest_additions_24h bigint,
  player_additions_24h bigint,
  node_additions_24h bigint,
  visitor_additions_24h bigint
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  select count(*) into player_count
  from auth.users
  where email is not null and email_confirmed_at is not null;

  select count(*) into player_additions_24h
  from auth.users
  where email is not null
    and email_confirmed_at is not null
    and created_at >= now() - interval '24 hours';

  if to_regclass('public.patches') is not null then
    execute 'select count(*) from public.patches' into patch_count;
    execute 'select count(*) from public.patches where created_at >= now() - interval ''24 hours''' into patch_additions_24h;
  else
    patch_count := null;
    patch_additions_24h := null;
  end if;

  if to_regclass('public.guilds') is not null then
    execute 'select count(*) from public.guilds' into guild_count;
    execute 'select count(*) from public.guilds where created_at >= now() - interval ''24 hours''' into guild_additions_24h;
  else
    guild_count := null;
    guild_additions_24h := null;
  end if;

  if to_regclass('public.ua_quest_pages') is not null then
    execute 'select count(*) from public.ua_quest_pages where status = ''published''' into quest_count;
    execute 'select count(*) from public.ua_quest_pages where status = ''published'' and published_at >= now() - interval ''24 hours''' into quest_additions_24h;
  else
    quest_count := null;
    quest_additions_24h := null;
  end if;

  select count(*) into node_count from public.network_nodes;
  select count(*) into node_additions_24h
    from public.network_nodes
    where created_at >= now() - interval '24 hours';

  select count(*) into unique_visitor_count from public.site_unique_visitors;
  select count(*) into visitor_additions_24h
    from public.site_unique_visitors
    where first_seen_at >= now() - interval '24 hours';

  return next;
end;
$$;

revoke all on function public.get_world_metrics() from public;
grant execute on function public.get_world_metrics() to anon, authenticated;
