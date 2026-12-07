-- Count only players who have completed email registration.
-- Anonymous guest identities and unverified email sign-ups are excluded.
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
  select count(*) into player_count
  from auth.users
  where email is not null
    and email_confirmed_at is not null;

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
