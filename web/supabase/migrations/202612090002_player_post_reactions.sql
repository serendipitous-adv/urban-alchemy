-- Public thumbs-up/down reactions for player journal updates.
-- Reaction identity is private; only aggregate counts and the current player's choice are exposed.

create table if not exists public.player_post_reactions (
  post_id uuid not null references public.player_posts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  reaction text not null check (reaction in ('up', 'down')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create index if not exists player_post_reactions_post_type_idx
  on public.player_post_reactions (post_id, reaction);

alter table public.player_post_reactions enable row level security;
revoke all on public.player_post_reactions from anon, authenticated;

create or replace function public.ua_list_player_post_reactions(p_post_ids uuid[])
returns table (
  post_id uuid,
  thumbs_up_count bigint,
  thumbs_down_count bigint,
  my_reaction text
)
language sql
stable
security definer
set search_path = ''
as $ua_list_player_post_reactions$
  select
    p.id,
    count(r.user_id) filter (where r.reaction = 'up'),
    count(r.user_id) filter (where r.reaction = 'down'),
    (
      select mine.reaction
      from public.player_post_reactions mine
      where mine.post_id = p.id
        and mine.user_id = auth.uid()
    )
  from public.player_posts p
  left join public.player_post_reactions r on r.post_id = p.id
  where p.id = any(coalesce(p_post_ids, '{}'::uuid[]))
  group by p.id;
$ua_list_player_post_reactions$;

revoke all on function public.ua_list_player_post_reactions(uuid[]) from public;
grant execute on function public.ua_list_player_post_reactions(uuid[]) to anon, authenticated;

create or replace function public.ua_toggle_player_post_reaction(p_post_id uuid, p_reaction text)
returns void
language plpgsql
security definer
set search_path = ''
as $ua_toggle_player_post_reaction$
declare
  v_user_id uuid := auth.uid();
  v_existing text;
begin
  if v_user_id is null then
    raise exception 'Sign in to react to journal updates.';
  end if;
  if p_reaction not in ('up', 'down') then
    raise exception 'Reaction must be up or down.';
  end if;
  if not exists (select 1 from public.player_posts where id = p_post_id) then
    raise exception 'Journal update not found.';
  end if;

  select reaction into v_existing
  from public.player_post_reactions
  where post_id = p_post_id and user_id = v_user_id;

  if v_existing = p_reaction then
    delete from public.player_post_reactions
    where post_id = p_post_id and user_id = v_user_id;
  else
    insert into public.player_post_reactions (post_id, user_id, reaction)
    values (p_post_id, v_user_id, p_reaction)
    on conflict (post_id, user_id)
    do update set reaction = excluded.reaction, updated_at = now();
  end if;
end;
$ua_toggle_player_post_reaction$;

revoke all on function public.ua_toggle_player_post_reaction(uuid, text) from public;
grant execute on function public.ua_toggle_player_post_reaction(uuid, text) to authenticated;

create or replace function public.ua_notify_player_post_liked()
returns trigger
language plpgsql
security definer
set search_path = ''
as $ua_notify_player_post_liked$
declare
  v_author_id uuid;
  v_actor_name text;
begin
  if new.reaction <> 'up' then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.reaction = new.reaction then
    return new;
  end if;

  select author_id into v_author_id
  from public.player_posts
  where id = new.post_id;

  if v_author_id is null then
    return new;
  end if;

  select coalesce(
    nullif(trim(p.display_name), ''),
    nullif(trim(p.handle), ''),
    'A player'
  )
  into v_actor_name
  from public.profiles p
  where p.id = new.user_id;

  insert into public.platform_notifications (
    user_id, actor_id, module_key, event_type, title, body, href, payload
  )
  values (
    v_author_id,
    new.user_id,
    'player',
    'player_update_liked',
    case when new.user_id = v_author_id then 'You liked your own update' else 'Your update got a thumbs up' end,
    case when new.user_id = v_author_id
      then 'You liked your journal update.'
      else coalesce(v_actor_name, 'A player') || ' liked your journal update.'
    end,
    null,
    jsonb_build_object('post_id', new.post_id, 'reaction', 'up')
  );

  return new;
end;
$ua_notify_player_post_liked$;

revoke all on function public.ua_notify_player_post_liked() from public, anon, authenticated;

drop trigger if exists player_post_reactions_notify_like on public.player_post_reactions;
create trigger player_post_reactions_notify_like
after insert or update of reaction on public.player_post_reactions
for each row execute function public.ua_notify_player_post_liked();
