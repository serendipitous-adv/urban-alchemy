-- Ensure pgcrypto's schema is included when the security-definer invite RPC hashes tokens.
-- Supabase commonly installs pgcrypto in the extensions schema; older installations
-- may have it in public. Including both schemas keeps either layout working.
create extension if not exists pgcrypto with schema extensions;

create or replace function public.ua_join_guild_by_invite(p_token text)
returns uuid
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $ua_join_guild_invite_pgcrypto$
declare
  v_invite public.guild_invites%rowtype;
  v_membership_status text;
begin
  if auth.uid() is null or not public.ua_is_verified_player() then
    raise exception 'A verified email-linked player account is required.';
  end if;

  select * into v_invite
  from public.guild_invites
  where token_hash = encode(digest(p_token, 'sha256'), 'hex')
    and revoked_at is null
    and (expires_at is null or expires_at > now())
    and (max_uses is null or use_count < max_uses)
  for update;

  if not found then
    raise exception 'This invitation link is invalid, expired, or has reached its use limit.';
  end if;

  select case when join_policy = 'request' then 'requested' else 'active' end
    into v_membership_status
  from public.guilds
  where id = v_invite.guild_id;

  insert into public.guild_memberships (guild_id,user_id,role,status,accepted_invite_id)
  values (v_invite.guild_id,auth.uid(),'member',v_membership_status,v_invite.id)
  on conflict (guild_id,user_id) do update
    set status = excluded.status, accepted_invite_id = excluded.accepted_invite_id;

  update public.guild_invites
  set use_count = use_count + 1
  where id = v_invite.id;

  return v_invite.guild_id;
end;
$ua_join_guild_invite_pgcrypto$;

revoke all on function public.ua_join_guild_by_invite(text) from public, anon;
grant execute on function public.ua_join_guild_by_invite(text) to authenticated;
