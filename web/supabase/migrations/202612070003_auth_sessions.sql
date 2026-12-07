-- Read-only session inventory for the signed-in player.
-- Supabase keeps auth.sessions outside the generated Data API. This narrowly
-- scoped SECURITY DEFINER function exposes only safe device/session metadata.
create or replace function public.ua_list_my_auth_sessions()
returns table (
  session_id uuid,
  created_at timestamptz,
  last_active_at timestamptz,
  user_agent text,
  is_current boolean
)
language sql
stable
security definer
set search_path = ''
as $function$
  select
    s.id,
    s.created_at,
    coalesce(s.refreshed_at, s.updated_at, s.created_at),
    s.user_agent,
    coalesce(s.id = nullif(
      current_setting('request.jwt.claims', true)::jsonb ->> 'session_id',
      ''
    )::uuid, false)
  from auth.sessions as s
  where s.user_id = auth.uid()
    and (s.not_after is null or s.not_after > now())
  order by coalesce(s.refreshed_at, s.updated_at, s.created_at) desc;
$function$;

revoke all on function public.ua_list_my_auth_sessions() from public;
revoke all on function public.ua_list_my_auth_sessions() from anon;
grant execute on function public.ua_list_my_auth_sessions() to authenticated;
