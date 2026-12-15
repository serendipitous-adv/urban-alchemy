-- Only email-verified, non-anonymous accounts belong in Players / Explore.
-- Guests retain access to their own profile so onboarding and email-linking work,
-- but cannot enumerate or read other guest profiles.
create or replace function public.ua_is_registered_player(p_player_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from auth.users u
    where u.id = p_player_id
      and u.email is not null
      and u.email_confirmed_at is not null
      and coalesce(u.is_anonymous, false) = false
  );
$$;

revoke all on function public.ua_is_registered_player(uuid) from public, anon;
grant execute on function public.ua_is_registered_player(uuid) to authenticated;

drop policy if exists "Profiles are publicly viewable" on public.profiles;
drop policy if exists "Profiles are visible to signed-in players" on public.profiles;
drop policy if exists "Registered players discover registered profiles" on public.profiles;

revoke select on public.profiles from anon;
grant select on public.profiles to authenticated;

create policy "Registered players discover registered profiles"
  on public.profiles
  for select
  to authenticated
  using (
    id = auth.uid()
    or (
      public.ua_is_verified_player()
      and public.ua_is_registered_player(id)
    )
  );
