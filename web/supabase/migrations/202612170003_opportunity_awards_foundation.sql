-- Canonical opportunity definitions and player award records.
-- Opportunity authoring/admin UI is intentionally deferred; definitions can
-- initially be managed through reviewed SQL migrations or the Supabase SQL editor.

create table if not exists public.ua_opportunity_definitions (
  opportunity_key text primary key check (opportunity_key ~ '^[a-z0-9_]+$'),
  category text not null default 'Opportunity',
  title text not null,
  description text not null default '',
  icon text not null default '✦',
  xp_reward integer not null default 0 check (xp_reward between 0 and 100000),
  trigger_event text not null default 'manual',
  display_order integer not null default 0,
  is_live boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.ua_player_opportunity_awards (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references auth.users(id) on delete cascade,
  opportunity_key text not null references public.ua_opportunity_definitions(opportunity_key) on delete restrict,
  source_event text not null check (length(trim(source_event)) > 0),
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  earned_at timestamptz not null default now(),
  unique(player_id, opportunity_key, source_event)
);

create index if not exists ua_player_opportunity_awards_player_earned_idx
  on public.ua_player_opportunity_awards(player_id, earned_at desc);

alter table public.ua_opportunity_definitions enable row level security;
alter table public.ua_player_opportunity_awards enable row level security;

grant select on public.ua_opportunity_definitions to authenticated;
grant select on public.ua_player_opportunity_awards to authenticated;

drop policy if exists "Players can view live opportunities and those awarded to them"
  on public.ua_opportunity_definitions;
create policy "Players can view live opportunities and those awarded to them"
  on public.ua_opportunity_definitions for select to authenticated
  using (
    is_live = true
    or exists (
      select 1 from public.ua_player_opportunity_awards a
      where a.opportunity_key = ua_opportunity_definitions.opportunity_key
        and a.player_id = auth.uid()
    )
  );

drop policy if exists "Players read their own opportunity awards"
  on public.ua_player_opportunity_awards;
create policy "Players read their own opportunity awards"
  on public.ua_player_opportunity_awards for select to authenticated
  using (player_id = auth.uid());

-- Internal award primitive. The source_event identifies the qualifying event;
-- the unique constraint prevents that same event awarding twice.
create or replace function public.ua_award_opportunity_internal(
  p_player_id uuid,
  p_opportunity_key text,
  p_source_event text,
  p_metadata jsonb default '{}'::jsonb
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_definition public.ua_opportunity_definitions%rowtype;
  v_award_id uuid;
begin
  if p_player_id is null
     or p_opportunity_key is null
     or p_source_event is null
     or length(trim(p_source_event)) = 0 then
    return null;
  end if;

  select * into v_definition
  from public.ua_opportunity_definitions
  where opportunity_key = p_opportunity_key and is_live = true;
  if not found then return null; end if;

  insert into public.ua_player_opportunity_awards
    (player_id, opportunity_key, source_event, metadata)
  values (
    p_player_id,
    p_opportunity_key,
    p_source_event,
    case when jsonb_typeof(p_metadata) = 'object' then p_metadata else '{}'::jsonb end
  )
  on conflict (player_id, opportunity_key, source_event) do nothing
  returning id into v_award_id;

  if v_award_id is null then return null; end if;

  if v_definition.xp_reward > 0 then
    insert into public.ua_xp_ledger
      (player_id, amount, reason, achievement_key, achievement_award_id, source_event)
    values (
      p_player_id,
      v_definition.xp_reward,
      'Opportunity: ' || v_definition.title,
      null,
      null,
      'opportunity-award:' || v_award_id::text
    )
    on conflict (player_id, source_event) do nothing;
  end if;

  perform public.ua_notify_player_award(
    p_player_id,
    'opportunity',
    p_opportunity_key,
    'Opportunity earned: ' || v_definition.title,
    v_definition.description,
    v_definition.xp_reward,
    'opportunity:' || v_award_id::text,
    jsonb_build_object(
      'opportunity_award_id', v_award_id,
      'icon', v_definition.icon,
      'category', v_definition.category
    )
  );

  return v_award_id;
end;
$$;

revoke all on function public.ua_award_opportunity_internal(uuid,text,text,jsonb)
  from public, anon, authenticated;

-- Deliberately no opportunity definitions are seeded yet. The catalog is ready
-- for curated entries, while player-facing award delivery is already reusable.
