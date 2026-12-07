-- Urban Alchemy Release 0: canonical platform foundation
-- Generated 2026-12-07. Apply once to a new Supabase PostgreSQL project.
-- RLS is enabled on every application table. No permissive client policies are
-- created in Release 0; later module releases must add and test explicit policies.

begin;

create extension if not exists pgcrypto;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- Identity ------------------------------------------------------------------

create table public.players (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique references auth.users(id) on delete set null,
  username text not null unique,
  display_name text,
  bio text,
  avatar_path text,
  visibility text not null default 'public'
    check (visibility in ('public', 'members', 'private')),
  status text not null default 'active'
    check (status in ('active', 'suspended', 'deleted')),
  preferences jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint players_username_format check (username ~ '^[a-zA-Z0-9_]{3,24}
);

create table public.seeds (
  id uuid primary key default gen_random_uuid(),
  created_by_player_id uuid references public.players(id) on delete set null,
  created_at timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb
);

create table public.seed_versions (
  id uuid primary key default gen_random_uuid(),
  seed_id uuid not null references public.seeds(id) on delete restrict,
  version_number integer not null check (version_number > 0),
  schema_version integer not null default 1 check (schema_version > 0),
  payload jsonb not null,
  payload_hash text not null,
  created_at timestamptz not null default now(),
  unique (seed_id, version_number),
  unique (seed_id, id)
);


-- World ---------------------------------------------------------------------

create table public.patches (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  description text,
  patch_type text not null default 'local'
    check (patch_type in ('local', 'thematic', 'network', 'temporary')),
  status text not null default 'draft'
    check (status in ('draft', 'published', 'archived')),
  created_by_player_id uuid not null references public.players(id) on delete restrict,
  parent_patch_id uuid references public.patches(id) on delete set null,
  metadata jsonb not null default '{}'::jsonb,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.places (
  id uuid primary key default gen_random_uuid(),
  patch_id uuid references public.patches(id) on delete set null,
  name text not null,
  description text,
  address_label text,
  latitude double precision,
  longitude double precision,
  visibility text not null default 'private'
    check (visibility in ('public', 'members', 'private')),
  created_by_player_id uuid references public.players(id) on delete set null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint places_coordinates_pair check (
    (latitude is null and longitude is null)
    or (latitude is not null and longitude is not null
      and latitude between -90 and 90 and longitude between -180 and 180)
  )
);

-- Seed planting, encounter, germination, and propagation records. These depend on World Places/Patches.
create table public.seed_plantings (
  id uuid primary key default gen_random_uuid(),
  seed_id uuid not null,
  seed_version_id uuid not null,
  planted_by_player_id uuid references public.players(id) on delete set null,
  patch_id uuid references public.patches(id) on delete set null,
  place_id uuid references public.places(id) on delete set null,
  planting_type text not null default 'digital'
    check (planting_type in ('digital', 'physical', 'network', 'other')),
  locator jsonb not null default '{}'::jsonb,
  status text not null default 'active'
    check (status in ('active', 'moved', 'removed')),
  planted_at timestamptz not null default now(),
  removed_at timestamptz,
  foreign key (seed_id, seed_version_id)
    references public.seed_versions(seed_id, id) on delete restrict
);

create table public.seed_encounters (
  id uuid primary key default gen_random_uuid(),
  planting_id uuid not null references public.seed_plantings(id) on delete restrict,
  discovered_by_player_id uuid references public.players(id) on delete set null,
  encounter_type text not null default 'discovery',
  occurred_at timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb
);

create table public.seed_germinations (
  id uuid primary key default gen_random_uuid(),
  encounter_id uuid not null references public.seed_encounters(id) on delete restrict,
  outcome jsonb not null default '{}'::jsonb,
  created_by_player_id uuid references public.players(id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.seed_lineage (
  parent_seed_id uuid not null references public.seeds(id) on delete restrict,
  child_seed_id uuid not null unique references public.seeds(id) on delete restrict,
  propagated_from_encounter_id uuid references public.seed_encounters(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (parent_seed_id, child_seed_id),
  constraint seed_lineage_not_self check (parent_seed_id <> child_seed_id)
);


-- Guilds --------------------------------------------------------------------

create table public.guilds (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  description text,
  purpose text,
  status text not null default 'draft'
    check (status in ('draft', 'published', 'archived')),
  created_by_player_id uuid not null references public.players(id) on delete restrict,
  home_patch_id uuid references public.patches(id) on delete set null,
  visibility text not null default 'public'
    check (visibility in ('public', 'members', 'private')),
  settings jsonb not null default '{}'::jsonb,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.guild_patches (
  guild_id uuid not null references public.guilds(id) on delete cascade,
  patch_id uuid not null references public.patches(id) on delete cascade,
  relationship text not null default 'operates_in'
    check (relationship in ('home', 'operates_in', 'supports')),
  created_at timestamptz not null default now(),
  primary key (guild_id, patch_id)
);

create table public.patch_stewards (
  patch_id uuid not null references public.patches(id) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  role text not null default 'steward'
    check (role in ('steward', 'moderator')),
  created_at timestamptz not null default now(),
  primary key (patch_id, player_id)
);

create table public.guild_memberships (
  id uuid primary key default gen_random_uuid(),
  guild_id uuid not null references public.guilds(id) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  role text not null default 'member'
    check (role in ('member', 'steward', 'owner')),
  status text not null default 'pending'
    check (status in ('pending', 'active', 'left', 'removed')),
  invited_by_player_id uuid references public.players(id) on delete set null,
  joined_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (guild_id, player_id)
);

-- Events and quests ---------------------------------------------------------

create table public.events (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  status text not null default 'draft'
    check (status in ('draft', 'published', 'cancelled', 'completed')),
  created_by_player_id uuid not null references public.players(id) on delete restrict,
  guild_id uuid references public.guilds(id) on delete set null,
  patch_id uuid references public.patches(id) on delete set null,
  place_id uuid references public.places(id) on delete set null,
  starts_at timestamptz,
  ends_at timestamptz,
  timezone text,
  metadata jsonb not null default '{}'::jsonb,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint events_time_order check (
    starts_at is null or ends_at is null or ends_at >= starts_at
  )
);

create table public.quests (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  created_by_player_id uuid not null references public.players(id) on delete restrict,
  guild_id uuid references public.guilds(id) on delete set null,
  patch_id uuid references public.patches(id) on delete set null,
  place_id uuid references public.places(id) on delete set null,
  status text not null default 'draft'
    check (status in ('draft', 'published', 'archived')),
  current_version_id uuid,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.quest_versions (
  id uuid primary key default gen_random_uuid(),
  quest_id uuid not null references public.quests(id) on delete restrict,
  version_number integer not null check (version_number > 0),
  title text not null,
  summary text,
  description text not null,
  objective text not null,
  instructions jsonb not null default '[]'::jsonb,
  requirements jsonb not null default '{}'::jsonb,
  reward_spec jsonb not null default '[]'::jsonb,
  duration_minutes integer check (duration_minutes is null or duration_minutes > 0),
  created_by_player_id uuid not null references public.players(id) on delete restrict,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  unique (quest_id, version_number),
  unique (quest_id, id)
);

alter table public.quests
  add constraint quests_current_version_fk
  foreign key (id, current_version_id)
  references public.quest_versions(quest_id, id)
  deferrable initially deferred;

create table public.quest_instances (
  id uuid primary key default gen_random_uuid(),
  quest_id uuid not null references public.quests(id) on delete restrict,
  quest_version_id uuid not null,
  created_by_player_id uuid not null references public.players(id) on delete restrict,
  event_id uuid references public.events(id) on delete set null,
  patch_id uuid references public.patches(id) on delete set null,
  place_id uuid references public.places(id) on delete set null,
  status text not null default 'open'
    check (status in ('scheduled', 'open', 'in_progress', 'completed', 'cancelled')),
  starts_at timestamptz,
  ends_at timestamptz,
  capacity integer check (capacity is null or capacity > 0),
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (quest_id, quest_version_id)
    references public.quest_versions(quest_id, id) on delete restrict,
  constraint quest_instances_time_order check (
    starts_at is null or ends_at is null or ends_at >= starts_at
  )
);

create table public.quest_participations (
  id uuid primary key default gen_random_uuid(),
  quest_instance_id uuid not null references public.quest_instances(id) on delete restrict,
  player_id uuid not null references public.players(id) on delete restrict,
  status text not null default 'joined'
    check (status in ('joined', 'withdrawn', 'completed')),
  joined_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (quest_instance_id, player_id)
);

create table public.quest_completions (
  id uuid primary key default gen_random_uuid(),
  participation_id uuid not null unique references public.quest_participations(id) on delete restrict,
  submitted_by_player_id uuid not null references public.players(id) on delete restrict,
  review_status text not null default 'self_attested'
    check (review_status in ('self_attested', 'pending_review', 'approved', 'rejected')),
  statement text,
  evidence_reference text,
  reviewed_by_player_id uuid references public.players(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

-- Inventory and economic audit ---------------------------------------------

create table public.inventory_item_definitions (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  description text,
  item_type text not null
    check (item_type in ('collectible', 'achievement', 'consumable', 'currency_marker', 'other')),
  metadata jsonb not null default '{}'::jsonb,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.player_inventory (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players(id) on delete restrict,
  item_definition_id uuid not null references public.inventory_item_definitions(id) on delete restrict,
  quantity numeric(20, 6) not null default 1 check (quantity > 0),
  source_type text,
  source_id uuid,
  issued_at timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb
);

create table public.ledger_entries (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players(id) on delete restrict,
  asset_code text not null,
  amount numeric(20, 6) not null check (amount <> 0),
  entry_type text not null,
  idempotency_key text not null unique,
  source_type text,
  source_id uuid,
  reverses_entry_id uuid references public.ledger_entries(id) on delete restrict,
  description text,
  created_by_player_id uuid references public.players(id) on delete set null,
  created_at timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb
);

-- Communications -----------------------------------------------------------

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  conversation_type text not null
    check (conversation_type in ('direct', 'guild', 'quest', 'event', 'announcement')),
  guild_id uuid references public.guilds(id) on delete cascade,
  quest_instance_id uuid references public.quest_instances(id) on delete cascade,
  event_id uuid references public.events(id) on delete cascade,
  created_by_player_id uuid references public.players(id) on delete set null,
  title text,
  created_at timestamptz not null default now(),
  constraint conversations_scope_check check (
    (conversation_type = 'guild' and guild_id is not null)
    or (conversation_type = 'quest' and quest_instance_id is not null)
    or (conversation_type = 'event' and event_id is not null)
    or (conversation_type in ('direct', 'announcement'))
  )
);

create table public.conversation_members (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  joined_at timestamptz not null default now(),
  last_read_at timestamptz,
  primary key (conversation_id, player_id)
);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_player_id uuid not null references public.players(id) on delete restrict,
  body text not null,
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  deleted_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  constraint messages_body_length check (char_length(body) between 1 and 10000)
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players(id) on delete cascade,
  notification_type text not null,
  title text not null,
  body text,
  resource_type text,
  resource_id uuid,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb
);

-- Transactional event outbox ------------------------------------------------

create table public.platform_events (
  id uuid primary key default gen_random_uuid(),
  event_type text not null,
  event_version integer not null default 1 check (event_version > 0),
  occurred_at timestamptz not null default now(),
  actor_player_id uuid references public.players(id) on delete set null,
  aggregate_type text not null,
  aggregate_id uuid not null,
  payload jsonb not null default '{}'::jsonb,
  published_at timestamptz,
  attempts integer not null default 0 check (attempts >= 0),
  created_at timestamptz not null default now()
);

-- Indexes -------------------------------------------------------------------

create index players_status_idx on public.players(status);
create index seeds_creator_idx on public.seeds(created_by_player_id);
create index seed_versions_seed_idx on public.seed_versions(seed_id, version_number desc);
create index seed_plantings_seed_idx on public.seed_plantings(seed_id, planted_at desc);
create index seed_plantings_patch_idx on public.seed_plantings(patch_id) where status = 'active';
create index seed_encounters_planting_idx on public.seed_encounters(planting_id, occurred_at desc);
create index seed_germinations_encounter_idx on public.seed_germinations(encounter_id, created_at desc);
create index seed_lineage_parent_idx on public.seed_lineage(parent_seed_id);
create index guild_patches_patch_idx on public.guild_patches(patch_id);
create index patch_stewards_player_idx on public.patch_stewards(player_id);
create index guild_memberships_player_idx on public.guild_memberships(player_id, status);
create index guild_memberships_guild_idx on public.guild_memberships(guild_id, status);
create index places_patch_idx on public.places(patch_id);
create index events_start_idx on public.events(starts_at) where status = 'published';
create index quests_discovery_idx on public.quests(status, published_at desc);
create index quests_creator_idx on public.quests(created_by_player_id);
create index quest_versions_quest_idx on public.quest_versions(quest_id, version_number desc);
create index quest_instances_status_start_idx on public.quest_instances(status, starts_at);
create index quest_instances_patch_idx on public.quest_instances(patch_id);
create index quest_participations_player_idx on public.quest_participations(player_id, status);
create index quest_completions_submitter_idx on public.quest_completions(submitted_by_player_id, created_at desc);
create index player_inventory_player_idx on public.player_inventory(player_id, issued_at desc);
create index ledger_entries_player_idx on public.ledger_entries(player_id, created_at desc);
create index messages_conversation_idx on public.messages(conversation_id, created_at);
create index notifications_player_unread_idx on public.notifications(player_id, created_at desc) where read_at is null;
create index platform_events_pending_idx on public.platform_events(created_at) where published_at is null;

-- Updated-at triggers -------------------------------------------------------

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'players', 'patches', 'places', 'guilds', 'guild_memberships',
    'events', 'quests', 'quest_instances', 'quest_participations',
    'inventory_item_definitions'
  ]
  loop
    execute format(
      'create trigger set_%I_updated_at before update on public.%I for each row execute function public.set_updated_at()',
      table_name, table_name
    );
  end loop;
end;
$$;

-- RLS: default deny until module-specific policies are introduced.
alter table public.players enable row level security;
alter table public.seeds enable row level security;
alter table public.seed_versions enable row level security;
alter table public.seed_plantings enable row level security;
alter table public.seed_encounters enable row level security;
alter table public.seed_germinations enable row level security;
alter table public.seed_lineage enable row level security;
alter table public.patches enable row level security;
alter table public.places enable row level security;
alter table public.guilds enable row level security;
alter table public.guild_patches enable row level security;
alter table public.patch_stewards enable row level security;
alter table public.guild_memberships enable row level security;
alter table public.events enable row level security;
alter table public.quests enable row level security;
alter table public.quest_versions enable row level security;
alter table public.quest_instances enable row level security;
alter table public.quest_participations enable row level security;
alter table public.quest_completions enable row level security;
alter table public.inventory_item_definitions enable row level security;
alter table public.player_inventory enable row level security;
alter table public.ledger_entries enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages enable row level security;
alter table public.notifications enable row level security;
alter table public.platform_events enable row level security;

comment on table public.players is 'Canonical pseudonymous Urban Alchemy player identity; authentication remains in Supabase Auth.';
comment on table public.seeds is 'Stable identity for a portable unit of possibility. Seed content, planting, and discovery are separate concerns.';
comment on table public.seed_versions is 'Immutable, versioned, self-contained Seed payloads. Do not store planting location or discovery history here.';
comment on table public.seed_plantings is 'Independent placements of a Seed Version into discoverable contexts; one Seed may have many plantings.';
comment on table public.seed_encounters is 'Discovery events associated with plantings; player attribution is optional.';
comment on table public.seed_germinations is 'Outcomes emerging from Seed encounters.';
comment on table public.seed_lineage is 'Optional parent-child lineage created through propagation.';
comment on table public.quests is 'Stable quest identity. Published instructions live in immutable quest_versions.';
comment on table public.quest_versions is 'Versioned quest definition snapshots; do not update a published version in place.';
comment on table public.quest_instances is 'A particular occurrence of a specific quest version.';
comment on table public.ledger_entries is 'Append-only economic audit trail; never store a client-authoritative balance.';
comment on table public.platform_events is 'Transactional outbox. Domain writes and corresponding events should commit together.';

commit;
),
  constraint players_auth_link_state check (auth_user_id is not null or status = 'deleted')
);

create table public.seeds (
  id uuid primary key default gen_random_uuid(),
  claim_code_hash text not null unique,
  created_by_player_id uuid not null references public.players(id) on delete restrict,
  claimed_by_player_id uuid references public.players(id) on delete restrict,
  status text not null default 'available'
    check (status in ('available', 'claimed', 'revoked')),
  created_at timestamptz not null default now(),
  claimed_at timestamptz,
  revoked_at timestamptz,
  constraint seeds_claim_state check (
    (status = 'available' and claimed_by_player_id is null and claimed_at is null)
    or (status = 'claimed' and claimed_by_player_id is not null and claimed_at is not null)
    or (status = 'revoked')
  )
);

-- World ---------------------------------------------------------------------

create table public.patches (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  description text,
  patch_type text not null default 'local'
    check (patch_type in ('local', 'thematic', 'network', 'temporary')),
  status text not null default 'draft'
    check (status in ('draft', 'published', 'archived')),
  created_by_player_id uuid not null references public.players(id) on delete restrict,
  parent_patch_id uuid references public.patches(id) on delete set null,
  metadata jsonb not null default '{}'::jsonb,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.places (
  id uuid primary key default gen_random_uuid(),
  patch_id uuid references public.patches(id) on delete set null,
  name text not null,
  description text,
  address_label text,
  latitude double precision,
  longitude double precision,
  visibility text not null default 'private'
    check (visibility in ('public', 'members', 'private')),
  created_by_player_id uuid references public.players(id) on delete set null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint places_coordinates_pair check (
    (latitude is null and longitude is null)
    or (latitude is not null and longitude is not null
      and latitude between -90 and 90 and longitude between -180 and 180)
  )
);

-- Guilds --------------------------------------------------------------------

create table public.guilds (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  description text,
  purpose text,
  status text not null default 'draft'
    check (status in ('draft', 'published', 'archived')),
  created_by_player_id uuid not null references public.players(id) on delete restrict,
  home_patch_id uuid references public.patches(id) on delete set null,
  visibility text not null default 'public'
    check (visibility in ('public', 'members', 'private')),
  settings jsonb not null default '{}'::jsonb,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.guild_patches (
  guild_id uuid not null references public.guilds(id) on delete cascade,
  patch_id uuid not null references public.patches(id) on delete cascade,
  relationship text not null default 'operates_in'
    check (relationship in ('home', 'operates_in', 'supports')),
  created_at timestamptz not null default now(),
  primary key (guild_id, patch_id)
);

create table public.patch_stewards (
  patch_id uuid not null references public.patches(id) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  role text not null default 'steward'
    check (role in ('steward', 'moderator')),
  created_at timestamptz not null default now(),
  primary key (patch_id, player_id)
);

create table public.guild_memberships (
  id uuid primary key default gen_random_uuid(),
  guild_id uuid not null references public.guilds(id) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  role text not null default 'member'
    check (role in ('member', 'steward', 'owner')),
  status text not null default 'pending'
    check (status in ('pending', 'active', 'left', 'removed')),
  invited_by_player_id uuid references public.players(id) on delete set null,
  joined_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (guild_id, player_id)
);

-- Events and quests ---------------------------------------------------------

create table public.events (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  status text not null default 'draft'
    check (status in ('draft', 'published', 'cancelled', 'completed')),
  created_by_player_id uuid not null references public.players(id) on delete restrict,
  guild_id uuid references public.guilds(id) on delete set null,
  patch_id uuid references public.patches(id) on delete set null,
  place_id uuid references public.places(id) on delete set null,
  starts_at timestamptz,
  ends_at timestamptz,
  timezone text,
  metadata jsonb not null default '{}'::jsonb,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint events_time_order check (
    starts_at is null or ends_at is null or ends_at >= starts_at
  )
);

create table public.quests (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  created_by_player_id uuid not null references public.players(id) on delete restrict,
  guild_id uuid references public.guilds(id) on delete set null,
  patch_id uuid references public.patches(id) on delete set null,
  place_id uuid references public.places(id) on delete set null,
  status text not null default 'draft'
    check (status in ('draft', 'published', 'archived')),
  current_version_id uuid,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.quest_versions (
  id uuid primary key default gen_random_uuid(),
  quest_id uuid not null references public.quests(id) on delete restrict,
  version_number integer not null check (version_number > 0),
  title text not null,
  summary text,
  description text not null,
  objective text not null,
  instructions jsonb not null default '[]'::jsonb,
  requirements jsonb not null default '{}'::jsonb,
  reward_spec jsonb not null default '[]'::jsonb,
  duration_minutes integer check (duration_minutes is null or duration_minutes > 0),
  created_by_player_id uuid not null references public.players(id) on delete restrict,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  unique (quest_id, version_number),
  unique (quest_id, id)
);

alter table public.quests
  add constraint quests_current_version_fk
  foreign key (id, current_version_id)
  references public.quest_versions(quest_id, id)
  deferrable initially deferred;

create table public.quest_instances (
  id uuid primary key default gen_random_uuid(),
  quest_id uuid not null references public.quests(id) on delete restrict,
  quest_version_id uuid not null,
  created_by_player_id uuid not null references public.players(id) on delete restrict,
  event_id uuid references public.events(id) on delete set null,
  patch_id uuid references public.patches(id) on delete set null,
  place_id uuid references public.places(id) on delete set null,
  status text not null default 'open'
    check (status in ('scheduled', 'open', 'in_progress', 'completed', 'cancelled')),
  starts_at timestamptz,
  ends_at timestamptz,
  capacity integer check (capacity is null or capacity > 0),
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (quest_id, quest_version_id)
    references public.quest_versions(quest_id, id) on delete restrict,
  constraint quest_instances_time_order check (
    starts_at is null or ends_at is null or ends_at >= starts_at
  )
);

create table public.quest_participations (
  id uuid primary key default gen_random_uuid(),
  quest_instance_id uuid not null references public.quest_instances(id) on delete restrict,
  player_id uuid not null references public.players(id) on delete restrict,
  status text not null default 'joined'
    check (status in ('joined', 'withdrawn', 'completed')),
  joined_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (quest_instance_id, player_id)
);

create table public.quest_completions (
  id uuid primary key default gen_random_uuid(),
  participation_id uuid not null unique references public.quest_participations(id) on delete restrict,
  submitted_by_player_id uuid not null references public.players(id) on delete restrict,
  review_status text not null default 'self_attested'
    check (review_status in ('self_attested', 'pending_review', 'approved', 'rejected')),
  statement text,
  evidence_reference text,
  reviewed_by_player_id uuid references public.players(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

-- Inventory and economic audit ---------------------------------------------

create table public.inventory_item_definitions (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  description text,
  item_type text not null
    check (item_type in ('collectible', 'achievement', 'consumable', 'currency_marker', 'other')),
  metadata jsonb not null default '{}'::jsonb,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.player_inventory (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players(id) on delete restrict,
  item_definition_id uuid not null references public.inventory_item_definitions(id) on delete restrict,
  quantity numeric(20, 6) not null default 1 check (quantity > 0),
  source_type text,
  source_id uuid,
  issued_at timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb
);

create table public.ledger_entries (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players(id) on delete restrict,
  asset_code text not null,
  amount numeric(20, 6) not null check (amount <> 0),
  entry_type text not null,
  idempotency_key text not null unique,
  source_type text,
  source_id uuid,
  reverses_entry_id uuid references public.ledger_entries(id) on delete restrict,
  description text,
  created_by_player_id uuid references public.players(id) on delete set null,
  created_at timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb
);

-- Communications -----------------------------------------------------------

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  conversation_type text not null
    check (conversation_type in ('direct', 'guild', 'quest', 'event', 'announcement')),
  guild_id uuid references public.guilds(id) on delete cascade,
  quest_instance_id uuid references public.quest_instances(id) on delete cascade,
  event_id uuid references public.events(id) on delete cascade,
  created_by_player_id uuid references public.players(id) on delete set null,
  title text,
  created_at timestamptz not null default now(),
  constraint conversations_scope_check check (
    (conversation_type = 'guild' and guild_id is not null)
    or (conversation_type = 'quest' and quest_instance_id is not null)
    or (conversation_type = 'event' and event_id is not null)
    or (conversation_type in ('direct', 'announcement'))
  )
);

create table public.conversation_members (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  joined_at timestamptz not null default now(),
  last_read_at timestamptz,
  primary key (conversation_id, player_id)
);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_player_id uuid not null references public.players(id) on delete restrict,
  body text not null,
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  deleted_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  constraint messages_body_length check (char_length(body) between 1 and 10000)
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players(id) on delete cascade,
  notification_type text not null,
  title text not null,
  body text,
  resource_type text,
  resource_id uuid,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb
);

-- Transactional event outbox ------------------------------------------------

create table public.platform_events (
  id uuid primary key default gen_random_uuid(),
  event_type text not null,
  event_version integer not null default 1 check (event_version > 0),
  occurred_at timestamptz not null default now(),
  actor_player_id uuid references public.players(id) on delete set null,
  aggregate_type text not null,
  aggregate_id uuid not null,
  payload jsonb not null default '{}'::jsonb,
  published_at timestamptz,
  attempts integer not null default 0 check (attempts >= 0),
  created_at timestamptz not null default now()
);

-- Indexes -------------------------------------------------------------------

create index players_status_idx on public.players(status);
create index seeds_creator_idx on public.seeds(created_by_player_id);
create index guild_patches_patch_idx on public.guild_patches(patch_id);
create index patch_stewards_player_idx on public.patch_stewards(player_id);
create index guild_memberships_player_idx on public.guild_memberships(player_id, status);
create index guild_memberships_guild_idx on public.guild_memberships(guild_id, status);
create index places_patch_idx on public.places(patch_id);
create index events_start_idx on public.events(starts_at) where status = 'published';
create index quests_discovery_idx on public.quests(status, published_at desc);
create index quests_creator_idx on public.quests(created_by_player_id);
create index quest_versions_quest_idx on public.quest_versions(quest_id, version_number desc);
create index quest_instances_status_start_idx on public.quest_instances(status, starts_at);
create index quest_instances_patch_idx on public.quest_instances(patch_id);
create index quest_participations_player_idx on public.quest_participations(player_id, status);
create index quest_completions_submitter_idx on public.quest_completions(submitted_by_player_id, created_at desc);
create index player_inventory_player_idx on public.player_inventory(player_id, issued_at desc);
create index ledger_entries_player_idx on public.ledger_entries(player_id, created_at desc);
create index messages_conversation_idx on public.messages(conversation_id, created_at);
create index notifications_player_unread_idx on public.notifications(player_id, created_at desc) where read_at is null;
create index platform_events_pending_idx on public.platform_events(created_at) where published_at is null;

-- Updated-at triggers -------------------------------------------------------

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'players', 'patches', 'places', 'guilds', 'guild_memberships',
    'events', 'quests', 'quest_instances', 'quest_participations',
    'inventory_item_definitions'
  ]
  loop
    execute format(
      'create trigger set_%I_updated_at before update on public.%I for each row execute function public.set_updated_at()',
      table_name, table_name
    );
  end loop;
end;
$$;

-- RLS: default deny until module-specific policies are introduced.
alter table public.players enable row level security;
alter table public.seeds enable row level security;
alter table public.patches enable row level security;
alter table public.places enable row level security;
alter table public.guilds enable row level security;
alter table public.guild_patches enable row level security;
alter table public.patch_stewards enable row level security;
alter table public.guild_memberships enable row level security;
alter table public.events enable row level security;
alter table public.quests enable row level security;
alter table public.quest_versions enable row level security;
alter table public.quest_instances enable row level security;
alter table public.quest_participations enable row level security;
alter table public.quest_completions enable row level security;
alter table public.inventory_item_definitions enable row level security;
alter table public.player_inventory enable row level security;
alter table public.ledger_entries enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages enable row level security;
alter table public.notifications enable row level security;
alter table public.platform_events enable row level security;

comment on table public.players is 'Canonical pseudonymous Urban Alchemy player identity; authentication remains in Supabase Auth.';
comment on table public.seeds is 'Claimable seed records; claim_code_hash stores only a one-way hash, never the raw claim code.';
comment on table public.quests is 'Stable quest identity. Published instructions live in immutable quest_versions.';
comment on table public.quest_versions is 'Versioned quest definition snapshots; do not update a published version in place.';
comment on table public.quest_instances is 'A particular occurrence of a specific quest version.';
comment on table public.ledger_entries is 'Append-only economic audit trail; never store a client-authoritative balance.';
comment on table public.platform_events is 'Transactional outbox. Domain writes and corresponding events should commit together.';

commit;
