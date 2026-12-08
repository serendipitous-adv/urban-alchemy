-- Communications: durable, first-class forums with Guild associations.
-- Forums are Communications resources; Guilds link to them rather than owning discussion records.

create table if not exists public.communication_forums (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references auth.users(id) on delete restrict,
  name text not null check (char_length(trim(name)) between 2 and 80),
  description text not null default '' check (char_length(description) <= 1000),
  access_mode text not null default 'public'
    check (access_mode in ('public','guild_members','invite_only')),
  status text not null default 'active' check (status in ('active','archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.guild_forums (
  guild_id uuid not null references public.guilds(id) on delete cascade,
  forum_id uuid not null references public.communication_forums(id) on delete cascade,
  is_primary boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (guild_id, forum_id)
);

create table if not exists public.forum_memberships (
  forum_id uuid not null references public.communication_forums(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('member','moderator')),
  status text not null default 'active' check (status in ('active','left','removed')),
  created_at timestamptz not null default now(),
  primary key (forum_id, user_id)
);

create table if not exists public.forum_topics (
  id uuid primary key default gen_random_uuid(),
  forum_id uuid not null references public.communication_forums(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete restrict,
  title text not null check (char_length(trim(title)) between 3 and 140),
  status text not null default 'open' check (status in ('open','locked','archived')),
  pinned_at timestamptz,
  last_activity_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.forum_posts (
  id uuid primary key default gen_random_uuid(),
  topic_id uuid not null references public.forum_topics(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete restrict,
  body text not null check (char_length(trim(body)) between 1 and 10000),
  edited_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists communication_forums_created_idx on public.communication_forums (created_at desc) where status = 'active';
create index if not exists guild_forums_forum_idx on public.guild_forums (forum_id);
create index if not exists forum_topics_forum_activity_idx on public.forum_topics (forum_id, pinned_at desc nulls last, last_activity_at desc);
create index if not exists forum_posts_topic_created_idx on public.forum_posts (topic_id, created_at asc);
create index if not exists forum_memberships_user_idx on public.forum_memberships (user_id, status);

create or replace function public.ua_can_access_forum(p_forum_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.communication_forums f
    where f.id = p_forum_id
      and f.status = 'active'
      and (
        f.access_mode = 'public'
        or f.created_by = auth.uid()
        or (
          f.access_mode = 'guild_members'
          and exists (
            select 1
            from public.guild_forums gf
            join public.guild_memberships gm on gm.guild_id = gf.guild_id
            where gf.forum_id = f.id and gm.user_id = auth.uid() and gm.status = 'active'
          )
        )
        or (
          f.access_mode = 'invite_only'
          and exists (
            select 1 from public.forum_memberships fm
            where fm.forum_id = f.id and fm.user_id = auth.uid() and fm.status = 'active'
          )
        )
      )
  );
$$;
revoke all on function public.ua_can_access_forum(uuid) from public;
grant execute on function public.ua_can_access_forum(uuid) to anon, authenticated;

create or replace function public.ua_is_forum_manager(p_forum_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.communication_forums f
    where f.id = p_forum_id
      and (
        f.created_by = auth.uid()
        or exists (
          select 1 from public.guild_forums gf
          join public.guilds g on g.id = gf.guild_id
          where gf.forum_id = f.id and g.owner_id = auth.uid()
        )
      )
  );
$$;
revoke all on function public.ua_is_forum_manager(uuid) from public;
grant execute on function public.ua_is_forum_manager(uuid) to authenticated;

create or replace function public.ua_can_post_to_forum(p_forum_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select auth.uid() is not null
    and public.ua_is_verified_player()
    and public.ua_can_access_forum(p_forum_id);
$$;
revoke all on function public.ua_can_post_to_forum(uuid) from public;
grant execute on function public.ua_can_post_to_forum(uuid) to authenticated;

create or replace function public.ua_create_default_guild_forum()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_forum_id uuid;
begin
  insert into public.communication_forums (created_by, name, description, access_mode)
  values (
    new.owner_id,
    'General Forum',
    'A shared place for questions, ideas, proposals and ongoing discussion.',
    case when new.visibility = 'public' then 'public' else 'guild_members' end
  )
  returning id into v_forum_id;

  insert into public.guild_forums (guild_id, forum_id, is_primary)
  values (new.id, v_forum_id, true);

  return new;
end;
$$;

drop trigger if exists guilds_create_default_forum on public.guilds;
create trigger guilds_create_default_forum
after insert on public.guilds
for each row execute function public.ua_create_default_guild_forum();

do $$
declare
  v_guild record;
  v_forum_id uuid;
begin
  for v_guild in
    select g.id, g.owner_id, g.visibility
    from public.guilds g
    where g.status = 'published'
      and not exists (select 1 from public.guild_forums gf where gf.guild_id = g.id and gf.is_primary)
  loop
    insert into public.communication_forums (created_by, name, description, access_mode)
    values (
      v_guild.owner_id,
      'General Forum',
      'A shared place for questions, ideas, proposals and ongoing discussion.',
      case when v_guild.visibility = 'public' then 'public' else 'guild_members' end
    )
    returning id into v_forum_id;

    insert into public.guild_forums (guild_id, forum_id, is_primary)
    values (v_guild.id, v_forum_id, true);
  end loop;
end;
$$;

create or replace function public.ua_create_standalone_forum(p_name text, p_description text default '')
returns uuid
language plpgsql security definer set search_path = ''
as $ua_create_standalone_forum$
declare
  v_forum_id uuid;
begin
  if not public.ua_is_verified_player() then
    raise exception 'A verified email-linked player account is required to create a forum.';
  end if;
  if char_length(trim(coalesce(p_name, ''))) not between 2 and 80 then
    raise exception 'Forum names must be between 2 and 80 characters.';
  end if;
  if char_length(coalesce(p_description, '')) > 1000 then
    raise exception 'Forum descriptions must be 1000 characters or fewer.';
  end if;
  insert into public.communication_forums (created_by, name, description, access_mode)
  values (auth.uid(), trim(p_name), trim(coalesce(p_description, '')), 'public')
  returning id into v_forum_id;
  return v_forum_id;
end;
$ua_create_standalone_forum$;
revoke all on function public.ua_create_standalone_forum(text, text) from public;
grant execute on function public.ua_create_standalone_forum(text, text) to authenticated;

create or replace function public.ua_create_forum_topic(p_forum_id uuid, p_title text, p_body text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_topic_id uuid;
begin
  if not public.ua_can_post_to_forum(p_forum_id) then
    raise exception 'You do not have permission to start a discussion in this forum.';
  end if;
  if char_length(trim(coalesce(p_title, ''))) not between 3 and 140 then
    raise exception 'Topic titles must be between 3 and 140 characters.';
  end if;
  if char_length(trim(coalesce(p_body, ''))) not between 1 and 10000 then
    raise exception 'The opening post must be between 1 and 10000 characters.';
  end if;

  insert into public.forum_topics (forum_id, author_id, title)
  values (p_forum_id, auth.uid(), trim(p_title))
  returning id into v_topic_id;

  insert into public.forum_posts (topic_id, author_id, body)
  values (v_topic_id, auth.uid(), trim(p_body));

  return v_topic_id;
end;
$$;
revoke all on function public.ua_create_forum_topic(uuid, text, text) from public;
grant execute on function public.ua_create_forum_topic(uuid, text, text) to authenticated;

create or replace function public.ua_touch_forum_topic()
returns trigger
language plpgsql security definer set search_path = ''
as $ua_touch_forum_topic$
begin
  update public.forum_topics
  set last_activity_at = new.created_at, updated_at = now()
  where id = new.topic_id;
  return new;
end;
$ua_touch_forum_topic$;

drop trigger if exists forum_posts_touch_topic on public.forum_posts;
create trigger forum_posts_touch_topic
after insert on public.forum_posts
for each row execute function public.ua_touch_forum_topic();


create or replace function public.ua_user_can_access_forum(p_forum_id uuid, p_user_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $ua_user_forum_access$
  select exists (
    select 1
    from public.communication_forums f
    where f.id = p_forum_id
      and f.status = 'active'
      and (
        f.access_mode = 'public'
        or f.created_by = p_user_id
        or (
          f.access_mode = 'guild_members'
          and exists (
            select 1 from public.guild_forums gf
            join public.guild_memberships gm on gm.guild_id = gf.guild_id
            where gf.forum_id = f.id and gm.user_id = p_user_id and gm.status = 'active'
          )
        )
        or (
          f.access_mode = 'invite_only'
          and exists (
            select 1 from public.forum_memberships fm
            where fm.forum_id = f.id and fm.user_id = p_user_id and fm.status = 'active'
          )
        )
      )
  );
$ua_user_forum_access$;
revoke all on function public.ua_user_can_access_forum(uuid, uuid) from public;

create or replace function public.ua_notify_forum_participants()
returns trigger
language plpgsql security definer set search_path = ''
as $ua_notify_forum$
declare
  v_topic public.forum_topics%rowtype;
begin
  select * into v_topic from public.forum_topics where id = new.topic_id;
  insert into public.platform_notifications
    (user_id, actor_id, module_key, event_type, title, body, href, payload)
  select recipients.user_id,
         new.author_id,
         'communications',
         'forum_reply',
         'New reply: ' || v_topic.title,
         'A player added to a discussion you participated in.',
         null,
         jsonb_build_object('forum_id', v_topic.forum_id, 'topic_id', v_topic.id, 'post_id', new.id)
  from (
    select v_topic.author_id as user_id
    union
    select p.author_id as user_id
    from public.forum_posts p
    where p.topic_id = new.topic_id
      and p.author_id <> new.author_id
  ) recipients
  where recipients.user_id <> new.author_id
    and public.ua_user_can_access_forum(v_topic.forum_id, recipients.user_id);
  return new;
end;
$ua_notify_forum$;

drop trigger if exists forum_posts_notify_participants on public.forum_posts;
create trigger forum_posts_notify_participants
after insert on public.forum_posts
for each row execute function public.ua_notify_forum_participants();

create trigger communication_forums_set_updated_at
before update on public.communication_forums
for each row execute function public.ua_set_updated_at();

create trigger forum_topics_set_updated_at
before update on public.forum_topics
for each row execute function public.ua_set_updated_at();

create trigger forum_posts_set_updated_at
before update on public.forum_posts
for each row execute function public.ua_set_updated_at();

alter table public.communication_forums enable row level security;
alter table public.guild_forums enable row level security;
alter table public.forum_memberships enable row level security;
alter table public.forum_topics enable row level security;
alter table public.forum_posts enable row level security;

grant select on public.communication_forums, public.guild_forums, public.forum_memberships, public.forum_topics, public.forum_posts to anon, authenticated;
grant insert on public.communication_forums to authenticated;
grant update (name, description, access_mode, status) on public.communication_forums to authenticated;
grant insert on public.forum_memberships to authenticated;
grant insert on public.forum_posts to authenticated;

create policy "Readable forums follow forum access"
on public.communication_forums for select to anon, authenticated
using (public.ua_can_access_forum(id));

create policy "Forum creators create forums"
on public.communication_forums for insert to authenticated
with check (created_by = auth.uid() and public.ua_is_verified_player());

create policy "Forum managers update forum settings"
on public.communication_forums for update to authenticated
using (public.ua_is_forum_manager(id))
with check (public.ua_is_forum_manager(id));

create policy "Readable Guild forum associations"
on public.guild_forums for select to anon, authenticated
using (public.ua_can_access_forum(forum_id));

create policy "Guild owners link forums"
on public.guild_forums for insert to authenticated
with check (exists (select 1 from public.guilds g where g.id = guild_id and g.owner_id = auth.uid()) and exists (select 1 from public.communication_forums f where f.id = forum_id and f.created_by = auth.uid()));

create policy "Forum members read their own membership"
on public.forum_memberships for select to authenticated
using (user_id = auth.uid() or public.ua_is_forum_manager(forum_id));

create policy "Forum managers grant memberships"
on public.forum_memberships for insert to authenticated
with check (public.ua_is_forum_manager(forum_id));

create policy "Readable topics follow forum access"
on public.forum_topics for select to anon, authenticated
using (public.ua_can_access_forum(forum_id));

create policy "Readable posts follow forum access"
on public.forum_posts for select to anon, authenticated
using (
  exists (
    select 1 from public.forum_topics t
    where t.id = topic_id and public.ua_can_access_forum(t.forum_id)
  )
);

create policy "Verified players reply to accessible open topics"
on public.forum_posts for insert to authenticated
with check (
  author_id = auth.uid()
  and exists (
    select 1 from public.forum_topics t
    where t.id = topic_id
      and t.status = 'open'
      and public.ua_can_post_to_forum(t.forum_id)
  )
);


-- Enable realtime delivery for forum posts when the standard Supabase publication exists.
do $ua_realtime$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'forum_posts'
     ) then
    alter publication supabase_realtime add table public.forum_posts;
  end if;
end;
$ua_realtime$;
