-- Background Radio: a server-managed, rights-verified station playlist.
-- Only approved program items are readable by players. All catalog writes are
-- reserved for trusted backend/admin workflows; the browser is read-only.

create table if not exists public.ua_radio_program_items (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('music','dj')),
  title text not null check (char_length(trim(title)) between 1 and 160),
  program_category text not null check (program_category in ('chillhop','childhood','dj_interlude')),
  creator_name text,
  audio_url text not null check (audio_url ~ '^https://'),
  sort_order integer not null,
  is_active boolean not null default false,
  license_code text not null check (license_code in ('public_domain','cc0','cc_by','cc_by_sa','direct_permission','original')),
  license_url text,
  source_url text,
  rights_notes text,
  rights_verified_at timestamptz,
  rights_verified_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint ua_radio_program_category_kind check (
    (kind = 'dj' and program_category = 'dj_interlude')
    or (kind = 'music' and program_category in ('chillhop','childhood'))
  ),
  constraint ua_radio_rights_proof check (
    not is_active or (
      rights_verified_at is not null
      and (
        license_code in ('public_domain','cc0','original')
        or (license_code in ('cc_by','cc_by_sa') and license_url is not null and source_url is not null)
        or (license_code = 'direct_permission' and rights_notes is not null)
      )
    )
  )
);

create index if not exists ua_radio_program_active_order_idx
  on public.ua_radio_program_items (sort_order, created_at)
  where is_active = true and rights_verified_at is not null;

alter table public.ua_radio_program_items enable row level security;
revoke all on public.ua_radio_program_items from public, anon, authenticated;
grant select on public.ua_radio_program_items to anon, authenticated;

drop policy if exists "Listeners can read the approved radio program" on public.ua_radio_program_items;
create policy "Listeners can read the approved radio program"
  on public.ua_radio_program_items for select to anon, authenticated
  using (is_active = true and rights_verified_at is not null);

create or replace function public.ua_touch_radio_program_item()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  new.updated_at := now();
  return new;
end;
$function$;

drop trigger if exists ua_radio_program_items_touch on public.ua_radio_program_items;
create trigger ua_radio_program_items_touch
  before update on public.ua_radio_program_items
  for each row execute function public.ua_touch_radio_program_item();

comment on table public.ua_radio_program_items is
  'Server-managed Background Radio playlist. Every active audio item must have verified reuse rights before it is visible to listeners.';
