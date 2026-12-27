-- Reversible player-account deactivation.
-- Deactivation is a recoverable state change, never an auth.users/profile delete.
-- The original Supabase UUID and all player-owned records remain intact.

create table if not exists public.ua_player_account_lifecycle (
  user_id uuid primary key references auth.users(id) on delete cascade,
  status text not null default 'active'
    check (status in ('active', 'deactivated')),
  deactivated_at timestamptz,
  reactivated_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint ua_player_account_lifecycle_state_check check (
    (status = 'active' and deactivated_at is null)
    or (status = 'deactivated' and deactivated_at is not null)
  )
);

alter table public.ua_player_account_lifecycle enable row level security;
revoke all on public.ua_player_account_lifecycle from public, anon, authenticated;

create or replace function public.ua_player_account_is_active(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select p_user_id is not null
    and not exists (
      select 1
      from public.ua_player_account_lifecycle l
      where l.user_id = p_user_id
        and l.status = 'deactivated'
    );
$function$;

create or replace function public.ua_is_active_player()
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select auth.uid() is not null
    and public.ua_player_account_is_active(auth.uid());
$function$;

revoke all on function public.ua_player_account_is_active(uuid) from public, anon;
revoke all on function public.ua_is_active_player() from public, anon;
grant execute on function public.ua_player_account_is_active(uuid) to authenticated;
grant execute on function public.ua_is_active_player() to authenticated;

create or replace function public.ua_get_my_account_lifecycle()
returns table (
  status text,
  deactivated_at timestamptz,
  reactivated_at timestamptz,
  can_reactivate boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise exception 'Sign in to view account status.';
  end if;

  return query
  select
    coalesce(l.status, 'active'),
    l.deactivated_at,
    l.reactivated_at,
    coalesce(l.status = 'deactivated' and s.created_at > l.deactivated_at, false)
  from (select v_user_id as id) requested
  left join public.ua_player_account_lifecycle l on l.user_id = requested.id
  left join auth.sessions s
    on s.id = nullif(current_setting('request.jwt.claims', true)::jsonb ->> 'session_id', '')::uuid
   and s.user_id = requested.id
   and (s.not_after is null or s.not_after > now());
end;
$function$;

create or replace function public.ua_deactivate_my_account()
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_is_anonymous boolean;
  v_email_confirmed_at timestamptz;
  v_deactivated_at timestamptz := now();
begin
  if v_user_id is null then
    raise exception 'Sign in before deactivating your account.';
  end if;

  select u.is_anonymous, u.email_confirmed_at
    into v_is_anonymous, v_email_confirmed_at
  from auth.users u
  where u.id = v_user_id;

  if not found or coalesce(v_is_anonymous, true) or v_email_confirmed_at is null then
    raise exception 'A verified email-linked account is required for recoverable deactivation.';
  end if;

  insert into public.ua_player_account_lifecycle (
    user_id, status, deactivated_at, reactivated_at, updated_at
  )
  values (v_user_id, 'deactivated', v_deactivated_at, null, v_deactivated_at)
  on conflict (user_id) do update
    set status = 'deactivated',
        deactivated_at = coalesce(public.ua_player_account_lifecycle.deactivated_at, excluded.deactivated_at),
        updated_at = excluded.updated_at;

  return v_deactivated_at;
end;
$function$;

create or replace function public.ua_reactivate_my_account()
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_is_anonymous boolean;
  v_email_confirmed_at timestamptz;
  v_deactivated_at timestamptz;
  v_session_created_at timestamptz;
begin
  if v_user_id is null then
    raise exception 'Sign in with the email linked to your original player identity to recover it.';
  end if;

  select u.is_anonymous, u.email_confirmed_at
    into v_is_anonymous, v_email_confirmed_at
  from auth.users u
  where u.id = v_user_id;

  if not found or coalesce(v_is_anonymous, true) or v_email_confirmed_at is null then
    raise exception 'A verified email-linked account is required to recover this player identity.';
  end if;

  select l.deactivated_at
    into v_deactivated_at
  from public.ua_player_account_lifecycle l
  where l.user_id = v_user_id
    and l.status = 'deactivated';

  if not found then
    raise exception 'This player account is not currently deactivated.';
  end if;

  select s.created_at
    into v_session_created_at
  from auth.sessions s
  where s.id = nullif(current_setting('request.jwt.claims', true)::jsonb ->> 'session_id', '')::uuid
    and s.user_id = v_user_id
    and (s.not_after is null or s.not_after > now());

  if v_session_created_at is null or v_session_created_at <= v_deactivated_at then
    raise exception 'Sign in again with your verified email to recover this deactivated account.';
  end if;

  update public.ua_player_account_lifecycle
  set status = 'active',
      reactivated_at = now(),
      updated_at = now()
  where user_id = v_user_id
    and status = 'deactivated';

  return true;
end;
$function$;

revoke all on function public.ua_get_my_account_lifecycle() from public, anon;
revoke all on function public.ua_deactivate_my_account() from public, anon;
revoke all on function public.ua_reactivate_my_account() from public, anon;
grant execute on function public.ua_get_my_account_lifecycle() to authenticated;
grant execute on function public.ua_deactivate_my_account() to authenticated;
grant execute on function public.ua_reactivate_my_account() to authenticated;

-- A deactivated player cannot read or write through ordinary authenticated
-- table access. Restrictive policies are ANDed with existing module policies,
-- preserving their existing ownership and visibility rules.
do $ua_active_account_policies$
declare
  v_table record;
begin
  for v_table in
    select c.relname
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind in ('r', 'p')
      and c.relrowsecurity
      and c.relname <> 'ua_player_account_lifecycle'
  loop
    execute format(
      'drop policy if exists %I on public.%I',
      'ua_active_account_required',
      v_table.relname
    );
    execute format(
      'create policy %I on public.%I as restrictive for all to authenticated using (public.ua_is_active_player()) with check (public.ua_is_active_player())',
      'ua_active_account_required',
      v_table.relname
    );
  end loop;
end;
$ua_active_account_policies$;

-- Deactivated profiles are no longer discoverable by other players.
drop policy if exists "Registered players discover registered profiles" on public.profiles;
create policy "Registered players discover registered profiles"
  on public.profiles
  for select to authenticated
  using (
    public.ua_player_account_is_active(id)
    and (
      id = auth.uid()
      or (public.ua_is_verified_player() and public.ua_is_registered_player(id))
    )
  );

-- SECURITY DEFINER write RPCs bypass RLS. This trigger closes that alternate
-- write path for authenticated callers while allowing trusted service-role
-- jobs and internal maintenance that do not carry a player auth.uid().
create or replace function public.ua_block_deactivated_player_writes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if auth.uid() is not null
     and coalesce(auth.role(), '') <> 'service_role'
     and not public.ua_is_active_player() then
    raise exception 'This player account is deactivated. Sign in and reactivate it to continue.';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$function$;

revoke all on function public.ua_block_deactivated_player_writes() from public, anon, authenticated;

do $ua_active_account_write_guards$
declare
  v_table record;
begin
  for v_table in
    select c.relname
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind in ('r', 'p')
      and c.relname <> 'ua_player_account_lifecycle'
  loop
    execute format(
      'drop trigger if exists ua_block_deactivated_player_writes on public.%I',
      v_table.relname
    );
    execute format(
      'create trigger ua_block_deactivated_player_writes before insert or update or delete on public.%I for each row execute function public.ua_block_deactivated_player_writes()',
      v_table.relname
    );
  end loop;
end;
$ua_active_account_write_guards$;

-- Keep all existing verified-player checks aligned with the lifecycle gate.
create or replace function public.ua_is_verified_player()
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from auth.users u
    where u.id = auth.uid()
      and u.email_confirmed_at is not null
      and coalesce(u.is_anonymous, false) = false
  )
  and public.ua_is_active_player();
$function$;

revoke all on function public.ua_is_verified_player() from public;
grant execute on function public.ua_is_verified_player() to authenticated;
