-- Public aggregate-only counters for the Lobby's World Situation panel.
-- Missing module tables return NULL so the UI can distinguish "not built" from zero.
create or replace function public.get_world_metrics()
returns table (
  patch_count bigint,
  guild_count bigint,
  quest_count bigint,
  player_count bigint
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  execute 'select count(*) from public.profiles' into player_count;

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

  return next;
end;
$$;

revoke all on function public.get_world_metrics() from public;
grant execute on function public.get_world_metrics() to anon, authenticated;
