-- Include public player avatar paths in the public Guild member directory.
-- Avatar files live in the public player-assets bucket; writes remain owner-restricted.

drop function if exists public.ua_list_public_guild_members(uuid);

create function public.ua_list_public_guild_members(p_guild_id uuid)
returns table (
  user_id uuid,
  display_name text,
  handle text,
  avatar_path text,
  role text,
  status text
)
language sql
stable
security definer
set search_path = ''
as $$
  with target_guild as (
    select g.id, g.owner_id
    from public.guilds g
    where g.id = p_guild_id
      and g.status = 'published'
      and g.visibility = 'public'
  ),
  visible_members as (
    select
      m.user_id,
      case when m.user_id = g.owner_id then 'founder' else m.role end as role
    from target_guild g
    join public.guild_memberships m on m.guild_id = g.id
    where m.status = 'active'

    union

    select g.owner_id as user_id, 'founder'::text as role
    from target_guild g
  )
  select
    vm.user_id,
    coalesce(
      nullif(btrim(p.display_name), ''),
      nullif(btrim(p.handle), ''),
      'Player'
    ) as display_name,
    p.handle,
    p.avatar_path,
    vm.role,
    'active'::text as status
  from visible_members vm
  left join public.profiles p on p.id = vm.user_id
  order by (vm.role = 'founder') desc, display_name asc;
$$;

revoke all on function public.ua_list_public_guild_members(uuid) from public;
grant execute on function public.ua_list_public_guild_members(uuid) to anon, authenticated;
