-- Allow verified players to join public Guilds directly or request membership.
create or replace function public.ua_join_guild(p_guild_id uuid)
returns text
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_guild public.guilds%rowtype;
  v_status text;
begin
  if auth.uid() is null or not public.ua_is_verified_player() then
    raise exception 'A verified email-linked player account is required.';
  end if;

  select * into v_guild
  from public.guilds
  where id = p_guild_id
    and status = 'published'
    and visibility = 'public'
  for update;

  if not found then
    raise exception 'This Guild is not publicly available.';
  end if;

  select status into v_status
  from public.guild_memberships
  where guild_id = p_guild_id and user_id = auth.uid()
  for update;

  if v_status = 'active' or v_status = 'requested' then
    return v_status;
  end if;

  if v_status = 'removed' then
    raise exception 'You cannot rejoin this Guild.';
  end if;

  v_status := case when v_guild.join_policy = 'request' then 'requested' else 'active' end;

  insert into public.guild_memberships (guild_id, user_id, role, status)
  values (p_guild_id, auth.uid(), 'member', v_status)
  on conflict (guild_id, user_id)
  do update set status = excluded.status
  where public.guild_memberships.status = 'left';

  return v_status;
end;
$$;

revoke all on function public.ua_join_guild(uuid) from public;
grant execute on function public.ua_join_guild(uuid) to authenticated;
