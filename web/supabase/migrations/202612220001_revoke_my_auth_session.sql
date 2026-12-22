-- Allow a player to revoke one of their own other-device refresh sessions.
-- The active session is never revocable through this function. Access tokens
-- already issued for the selected device remain valid until their JWT expiry.
create or replace function public.ua_revoke_my_auth_session(p_session_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  current_session_id uuid;
begin
  if auth.uid() is null then
    raise exception 'A signed-in player is required.';
  end if;

  current_session_id := nullif(
    current_setting('request.jwt.claims', true)::jsonb ->> 'session_id',
    ''
  )::uuid;

  if p_session_id = current_session_id then
    raise exception 'The current device session cannot be revoked here.';
  end if;

  delete from auth.sessions as s
  where s.id = p_session_id
    and s.user_id = auth.uid()
    and (s.not_after is null or s.not_after > now());

  return found;
end;
$function$;

revoke all on function public.ua_revoke_my_auth_session(uuid) from public;
revoke all on function public.ua_revoke_my_auth_session(uuid) from anon;
grant execute on function public.ua_revoke_my_auth_session(uuid) to authenticated;
