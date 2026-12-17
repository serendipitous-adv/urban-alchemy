-- Live Hall of Fame leaderboard backed by the canonical XP ledger.
-- Public ranking reveals only player-facing profile fields, never email or auth metadata.
create or replace function public.ua_xp_leaderboard(p_limit integer default 100)
returns table (
  leaderboard_rank bigint,
  player_id uuid,
  display_name text,
  handle text,
  avatar_path text,
  xp_total bigint,
  achievements_earned bigint
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $ua_xp_leaderboard$
begin
  if auth.uid() is null then
    raise exception 'Sign in to view the XP leaderboard.';
  end if;

  return query
  with xp_totals as (
    select ledger.player_id, sum(ledger.amount)::bigint as xp_total
    from public.ua_xp_ledger ledger
    group by ledger.player_id
    having sum(ledger.amount) > 0
  ),
  achievement_totals as (
    select awards.player_id, count(*)::bigint as achievements_earned
    from public.ua_player_achievements awards
    group by awards.player_id
  ),
  eligible_players as (
    select
      profiles.id as player_id,
      coalesce(nullif(trim(profiles.display_name), ''), 'Player') as display_name,
      profiles.handle,
      profiles.avatar_path,
      xp_totals.xp_total,
      coalesce(achievement_totals.achievements_earned, 0)::bigint as achievements_earned,
      profiles.created_at
    from xp_totals
    join public.profiles profiles on profiles.id = xp_totals.player_id
    join auth.users users on users.id = profiles.id
    left join achievement_totals on achievement_totals.player_id = profiles.id
    where users.email_confirmed_at is not null
  )
  select
    row_number() over (order by eligible.xp_total desc, eligible.created_at asc, eligible.player_id)::bigint,
    eligible.player_id,
    eligible.display_name,
    eligible.handle,
    eligible.avatar_path,
    eligible.xp_total,
    eligible.achievements_earned
  from eligible_players eligible
  order by eligible.xp_total desc, eligible.created_at asc, eligible.player_id
  limit least(greatest(coalesce(p_limit, 100), 1), 100);
end;
$ua_xp_leaderboard$;

revoke all on function public.ua_xp_leaderboard(integer) from public, anon;
grant execute on function public.ua_xp_leaderboard(integer) to authenticated;
