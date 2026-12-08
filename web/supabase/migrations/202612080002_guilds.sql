-- Guilds: purpose-led groups that can operate across Patches.
-- Drafts remain local to a guest device; only verified email-linked players publish.
create extension if not exists pgcrypto;

create or replace function public.ua_is_verified_player()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from auth.users u
    where u.id = auth.uid()
      and u.email_confirmed_at is not null
      and coalesce(u.is_anonymous, false) = false
  );
$$;
revoke all on function public.ua_is_verified_player() from public;
grant execute on function public.ua_is_verified_player() to authenticated;

create table if not exists public.guilds (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete restrict,
  name text not null check (char_length(trim(name)) between 2 and 48),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  tagline text not null check (char_length(trim(tagline)) between 2 and 120),
  purpose text not null check (char_length(trim(purpose)) between 5 and 1200),
  first_project text,
  visibility text not null default 'public' check (visibility in ('public','private')),
  join_policy text not null default 'open' check (join_policy in ('open','request')),
  status text not null default 'published' check (status in ('published','archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists guilds_public_directory_idx on public.guilds (created_at desc) where status = 'published' and visibility = 'public';
create trigger guilds_set_updated_at before update on public.guilds for each row execute function public.ua_set_updated_at();

create table if not exists public.guild_memberships (
  id uuid primary key default gen_random_uuid(),
  guild_id uuid not null references public.guilds(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('founder','steward','member')),
  status text not null default 'active' check (status in ('active','requested','left','removed')),
  created_at timestamptz not null default now(),
  unique (guild_id,user_id)
);
create index if not exists guild_memberships_user_idx on public.guild_memberships (user_id,status);
create index if not exists guild_memberships_guild_idx on public.guild_memberships (guild_id,status);

create table if not exists public.guild_invites (
  id uuid primary key default gen_random_uuid(),
  guild_id uuid not null references public.guilds(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete cascade,
  token_hash text not null unique,
  use_count integer not null default 0 check (use_count >= 0),
  max_uses integer check (max_uses is null or max_uses > 0),
  expires_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists guild_invites_guild_idx on public.guild_invites (guild_id,created_at desc);

alter table public.guilds enable row level security;
alter table public.guild_memberships enable row level security;
alter table public.guild_invites enable row level security;
grant select,insert,update on public.guilds to authenticated;
grant select,insert on public.guild_memberships to authenticated;
grant update (status) on public.guild_memberships to authenticated;
grant select,insert,update on public.guild_invites to authenticated;

create policy "Published public guilds are discoverable"
  on public.guilds for select to anon, authenticated
  using (status = 'published' and visibility = 'public');
create policy "Members and founders can see private guilds"
  on public.guilds for select to authenticated
  using (exists (select 1 from public.guild_memberships m where m.guild_id = id and m.user_id = auth.uid() and m.status = 'active'));
create policy "Verified players publish guilds"
  on public.guilds for insert to authenticated
  with check (owner_id = auth.uid() and public.ua_is_verified_player());
create policy "Guild owners update their guild"
  on public.guilds for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid() and public.ua_is_verified_player());

create policy "Players read their memberships"
  on public.guild_memberships for select to authenticated using (user_id = auth.uid());
create policy "Verified players create their own membership"
  on public.guild_memberships for insert to authenticated
  with check (
    user_id = auth.uid()
    and public.ua_is_verified_player()
    and exists (select 1 from public.guilds g where g.id = guild_id and g.owner_id = auth.uid())
  );
create policy "Players update their membership state"
  on public.guild_memberships for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and status = 'left');

create policy "Guild owners manage invitation links"
  on public.guild_invites for all to authenticated
  using (
    created_by = auth.uid()
    and public.ua_is_verified_player()
    and exists (select 1 from public.guilds g where g.id = guild_id and g.owner_id = auth.uid())
  )
  with check (
    created_by = auth.uid()
    and public.ua_is_verified_player()
    and exists (select 1 from public.guilds g where g.id = guild_id and g.owner_id = auth.uid())
  );

create or replace function public.ua_join_guild_by_invite(p_token text)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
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
  if not found then raise exception 'This invitation link is invalid, expired, or has reached its use limit.'; end if;
  select case when join_policy = 'request' then 'requested' else 'active' end
    into v_membership_status
  from public.guilds where id = v_invite.guild_id;
  insert into public.guild_memberships (guild_id,user_id,role,status)
  values (v_invite.guild_id,auth.uid(),'member',v_membership_status)
  on conflict (guild_id,user_id) do update set status = excluded.status;
  update public.guild_invites set use_count = use_count + 1 where id = v_invite.id;
  return v_invite.guild_id;
end;
$$;
revoke all on function public.ua_join_guild_by_invite(text) from public;
grant execute on function public.ua_join_guild_by_invite(text) to authenticated;
