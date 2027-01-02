-- Global mini-game identity, reusable Quest placements, lifecycle notifications,
-- and creator-controlled availability. Source ownership stays with the originator.

create table if not exists public.ua_minigames (
  game_id uuid primary key,
  originator_id uuid not null references auth.users(id) on delete restrict,
  origin_quest_id uuid not null references public.ua_quest_pages(id) on delete restrict,
  source_submission_id uuid not null unique references public.ua_minigame_submissions(id) on delete restrict,
  game_slug text not null unique,
  title text not null,
  description text not null,
  publication_status text not null default 'pending'
    check (publication_status in ('pending','published','withdrawn')),
  created_at timestamptz not null default now(),
  published_at timestamptz,
  updated_at timestamptz not null default now()
);

create table if not exists public.ua_minigame_quest_placements (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.ua_minigames(game_id) on delete cascade,
  quest_id uuid not null references public.ua_quest_pages(id) on delete cascade,
  added_by uuid not null references auth.users(id) on delete restrict,
  is_enabled boolean not null default true,
  disabled_by uuid references auth.users(id) on delete set null,
  disabled_at timestamptz,
  created_at timestamptz not null default now(),
  unique (game_id, quest_id)
);

create index if not exists ua_minigames_catalog_idx
  on public.ua_minigames (publication_status, title);
create index if not exists ua_minigame_placements_quest_idx
  on public.ua_minigame_quest_placements (quest_id, is_enabled);

alter table public.ua_minigames enable row level security;
alter table public.ua_minigame_quest_placements enable row level security;
revoke all on public.ua_minigames, public.ua_minigame_quest_placements from public, anon, authenticated;
grant select on public.ua_minigames, public.ua_minigame_quest_placements to authenticated;

create policy "Active players can view published mini-games"
  on public.ua_minigames for select to authenticated
  using (public.ua_is_active_player() and publication_status = 'published');

create policy "Players can view enabled Quest mini-game placements"
  on public.ua_minigame_quest_placements for select to authenticated
  using (
    public.ua_is_active_player()
    and is_enabled
    and exists (
      select 1 from public.ua_minigames g
      where g.game_id = game_id and g.publication_status = 'published'
    )
  );

-- Approval establishes the permanent game identity and initial Quest placement.
create or replace function public.ua_register_approved_minigame()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.status = 'creator_approved'
     and old.status is distinct from new.status then
    insert into public.ua_minigames (
      game_id, originator_id, origin_quest_id, source_submission_id,
      game_slug, title, description
    ) values (
      new.game_id, new.submitted_by, new.quest_id, new.id,
      new.game_slug, new.game_title, new.game_description
    )
    on conflict (game_id) do nothing;

    insert into public.ua_minigame_quest_placements (game_id, quest_id, added_by)
    values (new.game_id, new.quest_id, new.submitted_by)
    on conflict (game_id, quest_id) do nothing;
  end if;

  -- Maintainer publication is represented by the existing merged state.
  if new.status = 'merged' then
    update public.ua_minigames
    set publication_status = 'published',
        published_at = coalesce(published_at, now()),
        updated_at = now()
    where source_submission_id = new.id;
  end if;
  return new;
end;
$function$;

drop trigger if exists ua_register_approved_minigame
  on public.ua_minigame_submissions;
create trigger ua_register_approved_minigame
  after update of status on public.ua_minigame_submissions
  for each row execute function public.ua_register_approved_minigame();

-- Any Quest creator may add an already-published game to their own Quest.
-- The code owner is unchanged; adding a placement never transfers ownership.
create or replace function public.ua_add_minigame_to_my_quest(
  p_game_id uuid,
  p_quest_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_placement_id uuid;
begin
  if v_user_id is null or not public.ua_is_active_player() or not public.ua_is_verified_player() then
    raise exception 'An active, verified player account is required.';
  end if;
  if not exists (
    select 1 from public.ua_quest_pages q
    where q.id = p_quest_id and q.creator_id = v_user_id
  ) then
    raise exception 'You can only add games to a Quest you created.';
  end if;
  if not exists (
    select 1 from public.ua_minigames g
    where g.game_id = p_game_id and g.publication_status = 'published'
  ) then
    raise exception 'This mini-game is not published.';
  end if;

  insert into public.ua_minigame_quest_placements (game_id, quest_id, added_by)
  values (p_game_id, p_quest_id, v_user_id)
  on conflict (game_id, quest_id) do update
    set is_enabled = true, disabled_by = null, disabled_at = null
  returning id into v_placement_id;
  return v_placement_id;
end;
$function$;

-- The creator of a Quest placement can disable or restore that game at any time.
create or replace function public.ua_set_minigame_placement_enabled(
  p_placement_id uuid,
  p_enabled boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null or not public.ua_is_active_player() or not public.ua_is_verified_player() then
    raise exception 'An active, verified player account is required.';
  end if;
  update public.ua_minigame_quest_placements p
  set is_enabled = p_enabled,
      disabled_by = case when p_enabled then null else v_user_id end,
      disabled_at = case when p_enabled then null else now() end
  where p.id = p_placement_id
    and exists (
      select 1 from public.ua_quest_pages q
      where q.id = p.quest_id and q.creator_id = v_user_id
    );
  if not found then
    raise exception 'Only the Quest creator can change this game placement.';
  end if;
end;
$function$;

-- DB-backed lifecycle notices. Notifications are emitted by trusted triggers,
-- never by client-side best-effort calls.
create or replace function public.ua_notify_minigame_lifecycle()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_creator_id uuid;
  v_quest_title text;
  v_actor uuid;
  v_event text;
  v_title text;
  v_body text;
  v_recipient uuid;
begin
  select q.creator_id, q.title into v_creator_id, v_quest_title
  from public.ua_quest_pages q where q.id = new.quest_id;
  if tg_op = 'INSERT' then
    if v_creator_id is not null and v_creator_id <> new.submitted_by then
      insert into public.platform_notifications
        (user_id, actor_id, module_key, event_type, title, body, href, payload)
      values
        (v_creator_id, new.submitted_by, 'quests', 'minigame_submitted',
         'Mini-game awaiting review',
         format('%s was submitted for your Quest "%s".', new.game_title, v_quest_title),
         '#/quests', jsonb_build_object('quest_id', new.quest_id, 'submission_id', new.id, 'game_id', new.game_id));
    end if;
    return new;
  end if;

  if new.status is distinct from old.status then
    v_recipient := new.submitted_by;
    v_actor := new.reviewed_by;
    v_event := case new.status
      when 'creator_approved' then 'minigame_creator_approved'
      when 'changes_requested' then 'minigame_changes_requested'
      when 'declined' then 'minigame_declined'
      when 'merged' then 'minigame_published'
      else null end;
    v_title := case new.status
      when 'creator_approved' then 'Mini-game approved'
      when 'changes_requested' then 'Changes requested'
      when 'declined' then 'Mini-game declined'
      when 'merged' then 'Mini-game published'
      else null end;
    v_body := case new.status
      when 'creator_approved' then format('The creator approved "%s". It is awaiting publication checks.', new.game_title)
      when 'changes_requested' then format('The creator requested changes to "%s". %s', new.game_title, coalesce(new.review_note, ''))
      when 'declined' then format('The creator declined "%s". %s', new.game_title, coalesce(new.review_note, ''))
      when 'merged' then format('"%s" is now published and available to add to Quests.', new.game_title)
      else null end;
    if v_recipient is not null and v_event is not null then
      insert into public.platform_notifications
        (user_id, actor_id, module_key, event_type, title, body, href, payload)
      values
        (v_recipient, v_actor, 'quests', v_event, v_title, v_body,
         '#/quests', jsonb_build_object('quest_id', new.quest_id, 'submission_id', new.id, 'game_id', new.game_id));
    end if;
  end if;
  return new;
end;
$function$;

drop trigger if exists ua_minigame_lifecycle_notifications on public.ua_minigame_submissions;
create trigger ua_minigame_lifecycle_notifications
  after insert or update of status on public.ua_minigame_submissions
  for each row execute function public.ua_notify_minigame_lifecycle();

revoke all on function public.ua_register_approved_minigame() from public, anon, authenticated;
revoke all on function public.ua_notify_minigame_lifecycle() from public, anon, authenticated;
revoke all on function public.ua_add_minigame_to_my_quest(uuid, uuid) from public, anon;
revoke all on function public.ua_set_minigame_placement_enabled(uuid, boolean) from public, anon;
grant execute on function public.ua_add_minigame_to_my_quest(uuid, uuid) to authenticated;
grant execute on function public.ua_set_minigame_placement_enabled(uuid, boolean) to authenticated;

comment on table public.ua_minigames is
  'Global canonical mini-game identity and originator ownership; Quest placements are separate.';
comment on table public.ua_minigame_quest_placements is
  'Reusable placements of published mini-games in Quests, independently enabled by each Quest creator.';
