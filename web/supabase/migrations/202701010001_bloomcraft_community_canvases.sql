-- Bloomcraft community canvases and independent player sessions.
-- Original artwork is stored once; each player's region fills are stored separately.
create table if not exists public.ua_bloomcraft_canvases (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references auth.users(id) on delete restrict,
  title text not null check (char_length(trim(title)) between 1 and 100),
  image_path text not null unique,
  mime_type text not null check (mime_type in ('image/jpeg','image/png','image/webp')),
  byte_size bigint not null check (byte_size between 1 and 18874368),
  width integer not null check (width between 1 and 12000),
  height integer not null check (height between 1 and 12000),
  engine_version integer not null default 1,
  created_at timestamptz not null default now()
);
create index if not exists ua_bloomcraft_canvases_created_idx
  on public.ua_bloomcraft_canvases(created_at desc);
create index if not exists ua_bloomcraft_canvases_creator_idx
  on public.ua_bloomcraft_canvases(creator_id, created_at desc);

create table if not exists public.ua_bloomcraft_sessions (
  id uuid primary key default gen_random_uuid(),
  canvas_id uuid not null references public.ua_bloomcraft_canvases(id) on delete cascade,
  player_id uuid not null references auth.users(id) on delete cascade,
  engine_version integer not null default 1,
  complexity integer not null default 100 check (complexity between 10 and 100),
  region_count integer not null check (region_count between 1 and 20000),
  palette_count integer not null check (palette_count between 1 and 100),
  fills jsonb not null default '{}'::jsonb check (jsonb_typeof(fills) = 'object'),
  completed_regions integer not null default 0 check (completed_regions >= 0),
  progress_percent numeric(5,2) not null default 0 check (progress_percent between 0 and 100),
  last_played_at timestamptz not null default now(),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(canvas_id, player_id),
  check (completed_regions <= region_count)
);
create index if not exists ua_bloomcraft_sessions_player_idx
  on public.ua_bloomcraft_sessions(player_id, last_played_at desc);
create index if not exists ua_bloomcraft_sessions_canvas_idx
  on public.ua_bloomcraft_sessions(canvas_id);

create or replace function public.ua_bloomcraft_touch_session()
returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at = now();
  new.last_played_at = now();
  new.progress_percent = round((new.completed_regions::numeric / greatest(new.region_count,1)) * 100, 2);
  if new.completed_regions = new.region_count then
    new.completed_at = coalesce(new.completed_at, now());
  else
    new.completed_at = null;
  end if;
  return new;
end;
$$;
drop trigger if exists ua_bloomcraft_sessions_touch on public.ua_bloomcraft_sessions;
create trigger ua_bloomcraft_sessions_touch
before insert or update on public.ua_bloomcraft_sessions
for each row execute function public.ua_bloomcraft_touch_session();

alter table public.ua_bloomcraft_canvases enable row level security;
alter table public.ua_bloomcraft_sessions enable row level security;
grant select, insert on public.ua_bloomcraft_canvases to authenticated;
grant select, insert, update on public.ua_bloomcraft_sessions to authenticated;

drop policy if exists "Bloomcraft canvases are public" on public.ua_bloomcraft_canvases;
create policy "Bloomcraft canvases are public"
  on public.ua_bloomcraft_canvases for select to authenticated using (true);
drop policy if exists "Verified players publish Bloomcraft canvases" on public.ua_bloomcraft_canvases;
create policy "Verified players publish Bloomcraft canvases"
  on public.ua_bloomcraft_canvases for insert to authenticated
  with check (creator_id = auth.uid() and public.ua_is_active_player() and public.ua_is_verified_player());

drop policy if exists "Players read their Bloomcraft sessions" on public.ua_bloomcraft_sessions;
create policy "Players read their Bloomcraft sessions"
  on public.ua_bloomcraft_sessions for select to authenticated using (player_id = auth.uid());
drop policy if exists "Players create their Bloomcraft sessions" on public.ua_bloomcraft_sessions;
create policy "Players create their Bloomcraft sessions"
  on public.ua_bloomcraft_sessions for insert to authenticated
  with check (player_id = auth.uid() and public.ua_is_active_player());
drop policy if exists "Players update their Bloomcraft sessions" on public.ua_bloomcraft_sessions;
create policy "Players update their Bloomcraft sessions"
  on public.ua_bloomcraft_sessions for update to authenticated
  using (player_id = auth.uid() and public.ua_is_active_player())
  with check (player_id = auth.uid() and public.ua_is_active_player());

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('bloomcraft-canvases','bloomcraft-canvases',true,18874368,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = true, file_size_limit = 18874368,
  allowed_mime_types = array['image/jpeg','image/png','image/webp'];

drop policy if exists "Verified players upload Bloomcraft canvases" on storage.objects;
create policy "Verified players upload Bloomcraft canvases"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'bloomcraft-canvases'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.ua_is_active_player()
    and public.ua_is_verified_player()
  );
drop policy if exists "Bloomcraft canvas images are public" on storage.objects;
create policy "Bloomcraft canvas images are public"
  on storage.objects for select to public using (bucket_id = 'bloomcraft-canvases');

comment on table public.ua_bloomcraft_canvases is
  'Community-submitted immutable source artwork. New submissions are immediately visible to signed-in players.';
comment on table public.ua_bloomcraft_sessions is
  'Per-player Bloomcraft progress. Fills are independent for each canvas/player pair.';
