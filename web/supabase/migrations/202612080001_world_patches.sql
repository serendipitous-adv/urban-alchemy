-- Urban Alchemy World: first canonical geographic record.
-- Start with named patches and optional map centers. Polygon geometry and
-- external map-layer synchronization are intentionally deferred.

create extension if not exists pgcrypto;

create table if not exists public.patches (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete restrict,
  name text not null check (char_length(trim(name)) between 2 and 80),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  summary text not null default '' check (char_length(summary) <= 240),
  description text not null default '',
  locality text not null default '',
  region text not null default '',
  country_code text not null default '',
  center_lat double precision,
  center_lon double precision,
  status text not null default 'draft'
    check (status in ('draft', 'published', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint patches_center_pair check (
    (center_lat is null and center_lon is null)
    or (
      center_lat between -90 and 90
      and center_lon between -180 and 180
    )
  )
);

create index if not exists patches_status_name_idx
  on public.patches (status, name);

create index if not exists patches_owner_updated_idx
  on public.patches (owner_id, updated_at desc);

drop trigger if exists patches_set_updated_at on public.patches;
create trigger patches_set_updated_at
before update on public.patches
for each row execute function public.ua_set_updated_at();

alter table public.patches enable row level security;

grant select on public.patches to anon, authenticated;
grant insert, update, delete on public.patches to authenticated;

drop policy if exists "Anyone can view published patches" on public.patches;
create policy "Anyone can view published patches"
  on public.patches for select
  using (status = 'published');

drop policy if exists "Owners can view their patches" on public.patches;
create policy "Owners can view their patches"
  on public.patches for select to authenticated
  using (auth.uid() = owner_id);

drop policy if exists "Players create their own patches" on public.patches;
create policy "Players create their own patches"
  on public.patches for insert to authenticated
  with check (auth.uid() = owner_id);

drop policy if exists "Owners update their patches" on public.patches;
create policy "Owners update their patches"
  on public.patches for update to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

drop policy if exists "Owners delete draft patches" on public.patches;
create policy "Owners delete draft patches"
  on public.patches for delete to authenticated
  using (auth.uid() = owner_id and status = 'draft');

comment on table public.patches is
  'Canonical Urban Alchemy geographic communities. Published patches are public; draft records are owner-only.';
comment on column public.patches.center_lat is
  'Optional approximate map center, not a participant location or home address.';
comment on column public.patches.center_lon is
  'Optional approximate map center, not a participant location or home address.';
