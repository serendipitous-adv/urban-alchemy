-- Durable, server-side progress event capture.
-- Every event is idempotently recorded before it can award an achievement or opportunity.
-- Events without a real source table remain untracked rather than being fabricated.

create table if not exists public.ua_player_progress_events (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references auth.users(id) on delete cascade,
  event_key text not null check (event_key ~ '^[a-z0-9_.]+$'),
  source_event text not null check (length(trim(source_event)) > 0),
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now(),
  unique (player_id, event_key, source_event)
);
create index if not exists ua_player_progress_events_player_key_idx
  on public.ua_player_progress_events(player_id, event_key, created_at desc);

alter table public.ua_player_progress_events enable row level security;
grant select on public.ua_player_progress_events to authenticated;
drop policy if exists "Players read their own progress events" on public.ua_player_progress_events;
create policy "Players read their own progress events"
  on public.ua_player_progress_events for select to authenticated
  using (player_id = auth.uid());

-- Preserve the invite that actually admitted a member so the inviter's award
-- can be attributed even when a request-based guild join is approved later.
alter table public.guild_memberships
  add column if not exists accepted_invite_id uuid references public.guild_invites(id) on delete set null;

-- One trusted entry point for every source-table trigger.
-- Numeric suffixes in trigger_event (for example quest.created.5) are thresholds.
create or replace function public.ua_record_player_progress_event(
  p_player_id uuid,
  p_event_key text,
  p_source_event text,
  p_metadata jsonb default '{}'::jsonb
) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_event_id uuid;
  v_event_count bigint;
  v_definition record;
  v_threshold integer;
  v_opportunity record;
  v_metadata jsonb := case when jsonb_typeof(p_metadata) = 'object' then p_metadata else '{}'::jsonb end;
begin
  if p_player_id is null
     or p_event_key is null
     or p_event_key !~ '^[a-z0-9_.]+$'
     or p_source_event is null
     or length(trim(p_source_event)) = 0 then
    return false;
  end if;

  -- Serialize one player's counter for this event key so concurrent actions cannot skip a threshold.
  perform pg_advisory_xact_lock(hashtextextended(p_player_id::text || ':' || p_event_key, 0));

  insert into public.ua_player_progress_events(player_id, event_key, source_event, metadata)
  values (p_player_id, p_event_key, p_source_event, v_metadata)
  on conflict (player_id, event_key, source_event) do nothing
  returning id into v_event_id;

  -- Replayed database events must not generate another award, XP entry, or prompt.
  if v_event_id is null then return false; end if;

  select count(*) into v_event_count
  from public.ua_player_progress_events
  where player_id = p_player_id and event_key = p_event_key;

  for v_definition in
    select d.*
    from public.ua_achievement_definitions d
    where d.is_live = true
      and (
        d.trigger_event = p_event_key
        or (
          d.trigger_event like p_event_key || '.%'
          and substring(d.trigger_event from length(p_event_key) + 2) ~ '^[0-9]+$'
        )
      )
  loop
    if v_definition.trigger_event = p_event_key then
      perform public.ua_award_achievement_internal(
        p_player_id, v_definition.achievement_key,
        'progress:' || p_event_key || ':' || p_source_event,
        1, v_metadata
      );
    else
      v_threshold := substring(v_definition.trigger_event from length(p_event_key) + 2)::integer;
      if v_event_count >= v_threshold then
        perform public.ua_award_achievement_internal(
          p_player_id, v_definition.achievement_key,
          'progress:' || p_event_key || ':' || p_source_event,
          1, jsonb_build_object('event_count', v_event_count, 'threshold', v_threshold) || v_metadata
        );
      end if;
    end if;
  end loop;

  -- Opportunity definitions subscribe to the same canonical event names.
  for v_opportunity in
    select opportunity_key
    from public.ua_opportunity_definitions
    where is_live = true and trigger_event = p_event_key
  loop
    perform public.ua_award_opportunity_internal(
      p_player_id,
      v_opportunity.opportunity_key,
      'progress:' || p_event_key || ':' || p_source_event,
      v_metadata
    );
  end loop;

  return true;
end;
$$;
revoke all on function public.ua_record_player_progress_event(uuid,text,text,jsonb)
  from public, anon, authenticated;

-- Arrival is captured from the identity insert, including pre-existing guest identities
-- through the earlier foundation backfill.
create or replace function public.ua_award_first_arrival()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public.ua_record_player_progress_event(
    new.id, 'player.arrived', 'auth-user-created:' || new.id::text,
    jsonb_build_object('arrived_at', new.created_at)
  );
  return new;
end;
$$;
revoke all on function public.ua_award_first_arrival() from public, anon, authenticated;

-- Profile milestones: only real, non-placeholder values count.
create or replace function public.ua_progress_profile_changes()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if nullif(trim(new.display_name),'') is not null
     and lower(trim(new.display_name)) <> 'player'
     and (tg_op = 'INSERT' or old.display_name is distinct from new.display_name) then
    perform public.ua_record_player_progress_event(new.id,'profile.name_set','profile-name:' || new.id::text,'{}'::jsonb);
  end if;
  if nullif(trim(new.handle),'') is not null
     and (tg_op = 'INSERT' or old.handle is distinct from new.handle) then
    perform public.ua_record_player_progress_event(new.id,'profile.handle_set','profile-handle:' || new.id::text,'{}'::jsonb);
  end if;
  if nullif(trim(new.avatar_path),'') is not null
     and (tg_op = 'INSERT' or old.avatar_path is distinct from new.avatar_path) then
    perform public.ua_record_player_progress_event(new.id,'profile.avatar_set','profile-avatar:' || new.id::text,'{}'::jsonb);
  end if;
  if nullif(trim(new.bio),'') is not null
     and (tg_op = 'INSERT' or old.bio is distinct from new.bio) then
    perform public.ua_record_player_progress_event(new.id,'profile.bio_set','profile-bio:' || new.id::text,'{}'::jsonb);
  end if;
  if lower(trim(coalesce(new.display_name,''))) <> 'player'
     and nullif(trim(new.handle),'') is not null
     and nullif(trim(new.avatar_path),'') is not null
     and nullif(trim(new.bio),'') is not null then
    perform public.ua_record_player_progress_event(new.id,'profile.completed','profile-complete:' || new.id::text,'{}'::jsonb);
  end if;
  return new;
end;
$$;
revoke all on function public.ua_progress_profile_changes() from public, anon, authenticated;
drop trigger if exists ua_achievement_profile_changes on public.profiles;
drop trigger if exists ua_progress_profile_changes on public.profiles;
create trigger ua_progress_profile_changes
after insert or update of display_name,handle,avatar_path,bio on public.profiles
for each row execute function public.ua_progress_profile_changes();

-- Quest page creation and side-quest lifecycle.
create or replace function public.ua_progress_quest_created()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public.ua_record_player_progress_event(new.creator_id,'quest.first_created','quest-created:' || new.id::text,'{}'::jsonb);
  perform public.ua_record_player_progress_event(new.creator_id,'quest.created','quest-created:' || new.id::text,'{}'::jsonb);
  return new;
end;
$$;
revoke all on function public.ua_progress_quest_created() from public, anon, authenticated;
drop trigger if exists ua_achievement_quest_created on public.ua_quest_pages;
drop trigger if exists ua_progress_quest_created on public.ua_quest_pages;
create trigger ua_progress_quest_created after insert on public.ua_quest_pages
for each row execute function public.ua_progress_quest_created();

create or replace function public.ua_progress_sidequest_events()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'INSERT' then
    perform public.ua_record_player_progress_event(new.submitted_by,'sidequest.first_proposed','sidequest-proposed:' || new.id::text,'{}'::jsonb);
  elsif old.status = 'pending' and new.status = 'approved' then
    perform public.ua_record_player_progress_event(new.submitted_by,'sidequest.first_accepted','sidequest-accepted:' || new.id::text,'{}'::jsonb);
    perform public.ua_record_player_progress_event(new.submitted_by,'sidequest.first_created','sidequest-created:' || new.id::text,'{}'::jsonb);
  end if;
  return new;
end;
$$;
revoke all on function public.ua_progress_sidequest_events() from public, anon, authenticated;
drop trigger if exists ua_achievement_sidequest_events on public.ua_quest_sidequest_suggestions;
drop trigger if exists ua_progress_sidequest_events on public.ua_quest_sidequest_suggestions;
create trigger ua_progress_sidequest_events after insert or update of status
on public.ua_quest_sidequest_suggestions
for each row execute function public.ua_progress_sidequest_events();

-- Parties: custom creation, membership, messages, and actually-started sessions.
create or replace function public.ua_progress_party_created()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.room_type = 'custom' and new.host_id is not null then
    perform public.ua_record_player_progress_event(new.host_id,'party.first_created','party-created:' || new.id::text,'{}'::jsonb);
    perform public.ua_record_player_progress_event(new.host_id,'party.hosted','party-created:' || new.id::text,'{}'::jsonb);
  end if;
  return new;
end;
$$;
revoke all on function public.ua_progress_party_created() from public, anon, authenticated;
drop trigger if exists ua_achievement_party_room_created on public.ua_quest_party_rooms;
drop trigger if exists ua_progress_party_created on public.ua_quest_party_rooms;
create trigger ua_progress_party_created after insert on public.ua_quest_party_rooms
for each row execute function public.ua_progress_party_created();

create or replace function public.ua_progress_party_membership()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.status = 'accepted' and (tg_op = 'INSERT' or old.status is distinct from new.status) then
    perform public.ua_record_player_progress_event(new.player_id,'party.first_joined','party-joined:' || new.id::text,'{}'::jsonb);
    perform public.ua_record_player_progress_event(new.player_id,'quest.first_join','quest-party-joined:' || new.id::text,'{}'::jsonb);
  end if;
  return new;
end;
$$;
revoke all on function public.ua_progress_party_membership() from public, anon, authenticated;
drop trigger if exists ua_achievement_party_membership on public.ua_quest_party_members;
drop trigger if exists ua_progress_party_membership on public.ua_quest_party_members;
create trigger ua_progress_party_membership after insert or update of status
on public.ua_quest_party_members for each row execute function public.ua_progress_party_membership();

create or replace function public.ua_progress_party_message()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public.ua_record_player_progress_event(new.sender_id,'party.first_message','party-message:' || new.id::text,'{}'::jsonb);
  return new;
end;
$$;
revoke all on function public.ua_progress_party_message() from public, anon, authenticated;
drop trigger if exists ua_achievement_party_message on public.ua_quest_party_messages;
drop trigger if exists ua_progress_party_message on public.ua_quest_party_messages;
create trigger ua_progress_party_message after insert on public.ua_quest_party_messages
for each row execute function public.ua_progress_party_message();

create or replace function public.ua_progress_party_session_started()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare v_member record;
begin
  if old.status is distinct from new.status and new.status = 'started' then
    for v_member in
      select player_id from public.ua_quest_party_members
      where room_id = new.id and status = 'accepted'
      order by player_id
    loop
      perform public.ua_record_player_progress_event(
        v_member.player_id,'party.sessions',
        'party-session:' || new.id::text || ':' || v_member.player_id::text,
        jsonb_build_object('room_id',new.id,'quest_id',new.quest_id)
      );
    end loop;
  end if;
  return new;
end;
$$;
revoke all on function public.ua_progress_party_session_started() from public, anon, authenticated;
drop trigger if exists ua_progress_party_session_started on public.ua_quest_party_rooms;
create trigger ua_progress_party_session_started after update of status
on public.ua_quest_party_rooms for each row execute function public.ua_progress_party_session_started();

-- Guild creation, joining, and stewardship.
create or replace function public.ua_progress_guild_created()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public.ua_record_player_progress_event(new.owner_id,'guild.first_created','guild-created:' || new.id::text,'{}'::jsonb);
  return new;
end;
$$;
revoke all on function public.ua_progress_guild_created() from public, anon, authenticated;
drop trigger if exists ua_achievement_guild_created on public.guilds;
drop trigger if exists ua_progress_guild_created on public.guilds;
create trigger ua_progress_guild_created after insert on public.guilds
for each row execute function public.ua_progress_guild_created();

create or replace function public.ua_progress_guild_membership()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $ua_guild_membership$
declare v_inviter uuid;
begin
  if new.status = 'active' and (tg_op = 'INSERT' or old.status is distinct from new.status) then
    perform public.ua_record_player_progress_event(new.user_id,'guild.first_joined','guild-joined:' || new.id::text,'{}'::jsonb);
    perform public.ua_record_player_progress_event(new.user_id,'guild.joined','guild-joined:' || new.id::text,'{}'::jsonb);
  end if;
  if new.status = 'active' and new.role = 'steward'
     and (tg_op = 'INSERT' or old.role is distinct from new.role) then
    perform public.ua_record_player_progress_event(new.user_id,'guild.first_steward','guild-steward:' || new.id::text,'{}'::jsonb);
  end if;
  if new.status = 'active' and new.accepted_invite_id is not null
     and (tg_op = 'INSERT' or old.accepted_invite_id is distinct from new.accepted_invite_id) then
    select created_by into v_inviter
    from public.guild_invites where id = new.accepted_invite_id;
    if v_inviter is not null and v_inviter <> new.user_id then
      perform public.ua_record_player_progress_event(
        v_inviter,'guild.invite_accepted',
        'guild-invite-accepted:' || new.accepted_invite_id::text || ':' || new.user_id::text,
        jsonb_build_object('guild_id',new.guild_id,'member_id',new.user_id)
      );
    end if;
  end if;
  return new;
end;
$ua_guild_membership$;
revoke all on function public.ua_progress_guild_membership() from public, anon, authenticated;
drop trigger if exists ua_achievement_guild_membership on public.guild_memberships;
drop trigger if exists ua_progress_guild_membership on public.guild_memberships;
create trigger ua_progress_guild_membership after insert or update of status,role,accepted_invite_id
on public.guild_memberships for each row execute function public.ua_progress_guild_membership();

-- Messages: count distinct conversation partners for both participants, not raw message volume.
create or replace function public.ua_progress_direct_message()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_pair_key text := least(new.sender_id::text,new.recipient_id::text) || ':' || greatest(new.sender_id::text,new.recipient_id::text);
  v_first_player uuid := case when new.sender_id::text < new.recipient_id::text then new.sender_id else new.recipient_id end;
  v_second_player uuid := case when new.sender_id::text < new.recipient_id::text then new.recipient_id else new.sender_id end;
begin
  perform public.ua_record_player_progress_event(new.sender_id,'communication.first_dm','direct-message:' || new.id::text,'{}'::jsonb);
  -- Always acquire the shared conversation counter locks in the same player order.
  perform public.ua_record_player_progress_event(v_first_player,'communication.players','dm-partner:' || v_pair_key,'{}'::jsonb);
  perform public.ua_record_player_progress_event(v_second_player,'communication.players','dm-partner:' || v_pair_key,'{}'::jsonb);
  return new;
end;
$$;
revoke all on function public.ua_progress_direct_message() from public, anon, authenticated;
drop trigger if exists ua_achievement_direct_message on public.direct_messages;
drop trigger if exists ua_progress_direct_message on public.direct_messages;
create trigger ua_progress_direct_message after insert on public.direct_messages
for each row execute function public.ua_progress_direct_message();

-- Forums: topics and subsequent posts are separate accomplishments.
create or replace function public.ua_progress_forum_topic()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public.ua_record_player_progress_event(new.author_id,'communication.first_topic','forum-topic:' || new.id::text,'{}'::jsonb);
  return new;
end;
$$;
revoke all on function public.ua_progress_forum_topic() from public, anon, authenticated;
drop trigger if exists ua_achievement_forum_topic on public.forum_topics;
drop trigger if exists ua_progress_forum_topic on public.forum_topics;
create trigger ua_progress_forum_topic after insert on public.forum_topics
for each row execute function public.ua_progress_forum_topic();

create or replace function public.ua_progress_forum_reply()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if exists(select 1 from public.forum_posts p where p.topic_id = new.topic_id and p.id <> new.id) then
    perform public.ua_record_player_progress_event(new.author_id,'communication.first_reply','forum-reply:' || new.id::text,'{}'::jsonb);
  end if;
  return new;
end;
$$;
revoke all on function public.ua_progress_forum_reply() from public, anon, authenticated;
drop trigger if exists ua_achievement_forum_reply on public.forum_posts;
drop trigger if exists ua_progress_forum_reply on public.forum_posts;
create trigger ua_progress_forum_reply after insert on public.forum_posts
for each row execute function public.ua_progress_forum_reply();

-- Social follows: the follower and recipient both receive the appropriate progress event.
create or replace function public.ua_progress_player_follow()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public.ua_record_player_progress_event(
    new.follower_id,'social.first_follow',
    'player-follow:' || new.follower_id::text || ':' || new.followed_id::text,'{}'::jsonb
  );
  perform public.ua_record_player_progress_event(
    new.followed_id,'social.first_follower',
    'player-follower:' || new.follower_id::text || ':' || new.followed_id::text,'{}'::jsonb
  );
  perform public.ua_record_player_progress_event(
    new.followed_id,'social.followers',
    'player-follower:' || new.follower_id::text || ':' || new.followed_id::text,'{}'::jsonb
  );
  return new;
end;
$$;
revoke all on function public.ua_progress_player_follow() from public, anon, authenticated;
drop trigger if exists ua_progress_player_follow on public.player_follows;
create trigger ua_progress_player_follow after insert on public.player_follows
for each row execute function public.ua_progress_player_follow();

-- Group conversations and messages are distinct from one-to-one direct messages.
create or replace function public.ua_progress_group_conversation_created()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $ua_group_conversation_created$
begin
  perform public.ua_record_player_progress_event(
    new.created_by,'communication.first_group_conversation',
    'group-conversation:' || new.id::text,'{}'::jsonb
  );
  return new;
end;
$ua_group_conversation_created$;
revoke all on function public.ua_progress_group_conversation_created() from public, anon, authenticated;
drop trigger if exists ua_progress_group_conversation_created on public.group_conversations;
create trigger ua_progress_group_conversation_created after insert on public.group_conversations
for each row execute function public.ua_progress_group_conversation_created();

create or replace function public.ua_progress_group_message()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $ua_group_message$
declare v_member record; v_pair_key text;
begin
  perform public.ua_record_player_progress_event(
    new.sender_id,'communication.first_group_message',
    'group-message:' || new.id::text,'{}'::jsonb
  );
  -- Count each distinct group member as a conversation partner for the sender.
  for v_member in
    select user_id from public.group_conversation_members
    where conversation_id=new.conversation_id and user_id <> new.sender_id
    order by user_id
  loop
    v_pair_key := least(new.sender_id::text,v_member.user_id::text) || ':' ||
                  greatest(new.sender_id::text,v_member.user_id::text);
    perform public.ua_record_player_progress_event(
      new.sender_id,'communication.players','dm-partner:' || v_pair_key,
      jsonb_build_object('conversation_id',new.conversation_id,'group_message_id',new.id)
    );
  end loop;
  return new;
end;
$ua_group_message$;
revoke all on function public.ua_progress_group_message() from public, anon, authenticated;
drop trigger if exists ua_progress_group_message on public.group_messages;
create trigger ua_progress_group_message after insert on public.group_messages
for each row execute function public.ua_progress_group_message();

-- Player journal updates and reactions.
create or replace function public.ua_progress_player_post_created()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $ua_player_post_created$
begin
  perform public.ua_record_player_progress_event(new.author_id,'player.first_update','player-post:' || new.id::text,'{}'::jsonb);
  perform public.ua_record_player_progress_event(new.author_id,'player.updates','player-post:' || new.id::text,'{}'::jsonb);
  return new;
end;
$ua_player_post_created$;
revoke all on function public.ua_progress_player_post_created() from public, anon, authenticated;
drop trigger if exists ua_progress_player_post_created on public.player_posts;
create trigger ua_progress_player_post_created after insert on public.player_posts
for each row execute function public.ua_progress_player_post_created();

create or replace function public.ua_progress_player_post_reaction()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $ua_player_post_reaction$
declare v_author_id uuid;
begin
  select author_id into v_author_id from public.player_posts where id = new.post_id;
  if v_author_id is not null and new.user_id <> v_author_id then
    perform public.ua_record_player_progress_event(
      new.user_id,'player.first_reaction',
      'player-reaction:' || new.post_id::text || ':' || new.user_id::text,
      jsonb_build_object('post_id',new.post_id,'reaction',new.reaction)
    );
  end if;
  return new;
end;
$ua_player_post_reaction$;
revoke all on function public.ua_progress_player_post_reaction() from public, anon, authenticated;
drop trigger if exists ua_progress_player_post_reaction on public.player_post_reactions;
create trigger ua_progress_player_post_reaction after insert or update of reaction
on public.player_post_reactions for each row execute function public.ua_progress_player_post_reaction();

-- Keep invitation acceptance attributed to the inviter, including request-based joins
-- that become active after an approval. The original validation and use-limit rules remain.
create or replace function public.ua_join_guild_by_invite(p_token text)
returns uuid
language plpgsql security definer set search_path = public, pg_temp as $ua_join_guild_invite$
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
  insert into public.guild_memberships (guild_id,user_id,role,status,accepted_invite_id)
  values (v_invite.guild_id,auth.uid(),'member',v_membership_status,v_invite.id)
  on conflict (guild_id,user_id) do update
    set status = excluded.status, accepted_invite_id = excluded.accepted_invite_id;
  update public.guild_invites set use_count = use_count + 1 where id = v_invite.id;
  return v_invite.guild_id;
end;
$ua_join_guild_invite$;
revoke all on function public.ua_join_guild_by_invite(text) from public;
grant execute on function public.ua_join_guild_by_invite(text) to authenticated;

-- These group-chat achievements were absent from the initial catalog.
insert into public.ua_achievement_definitions
  (achievement_key,category,title,description,icon,tier,xp_reward,trigger_event,display_order,is_secret,is_live)
values
  ('first_group_conversation','Connection','Bring a Circle Together','Create your first group conversation.','✧','common',15,'communication.first_group_conversation',680,false,true),
  ('first_group_message','Connection','Group Voice','Send your first message in a group conversation.','✧','common',10,'communication.first_group_message',690,false,true)
on conflict (achievement_key) do update set
  category=excluded.category,title=excluded.title,description=excluded.description,
  icon=excluded.icon,tier=excluded.tier,xp_reward=excluded.xp_reward,
  trigger_event=excluded.trigger_event,display_order=excluded.display_order,
  is_secret=excluded.is_secret,is_live=true;

-- Enable the milestones whose source events are now recorded and threshold-tested.
update public.ua_achievement_definitions
set is_live = true
where achievement_key in (
  'first_arrival','claimed_identity','claimed_handle','profile_portrait','profile_story','profile_complete',
  'first_quest_created','quests_created_5','first_quest_join',
  'first_sidequest_proposed','first_sidequest_accepted','first_sidequest_created',
  'first_party_created','first_party_joined','party_host_5','party_sessions_5','first_party_message',
  'first_guild_created','first_guild_joined','guilds_joined_3','guild_steward','guild_invite_accepted',
  'first_direct_message','conversations_5','first_forum_topic','first_forum_reply',
  'first_follow','first_follower','followers_10','first_update','updates_10','first_reaction',
  'first_group_conversation','first_group_message'
);

-- Reconcile existing source records through the same idempotent event path.
-- This lets current players receive newly connected milestones without inventing history.
do $ua_progress_backfill$
declare r record; v_pair_key text;
begin
  for r in select id, created_at from auth.users loop
    perform public.ua_record_player_progress_event(r.id,'player.arrived','auth-user-created:' || r.id::text,jsonb_build_object('arrived_at',r.created_at));
  end loop;

  for r in select id,display_name,handle,avatar_path,bio from public.profiles loop
    if nullif(trim(r.display_name),'') is not null and lower(trim(r.display_name)) <> 'player' then
      perform public.ua_record_player_progress_event(r.id,'profile.name_set','profile-name:' || r.id::text,'{}'::jsonb);
    end if;
    if nullif(trim(r.handle),'') is not null then
      perform public.ua_record_player_progress_event(r.id,'profile.handle_set','profile-handle:' || r.id::text,'{}'::jsonb);
    end if;
    if nullif(trim(r.avatar_path),'') is not null then
      perform public.ua_record_player_progress_event(r.id,'profile.avatar_set','profile-avatar:' || r.id::text,'{}'::jsonb);
    end if;
    if nullif(trim(r.bio),'') is not null then
      perform public.ua_record_player_progress_event(r.id,'profile.bio_set','profile-bio:' || r.id::text,'{}'::jsonb);
    end if;
    if lower(trim(coalesce(r.display_name,''))) <> 'player'
       and nullif(trim(r.handle),'') is not null
       and nullif(trim(r.avatar_path),'') is not null
       and nullif(trim(r.bio),'') is not null then
      perform public.ua_record_player_progress_event(r.id,'profile.completed','profile-complete:' || r.id::text,'{}'::jsonb);
    end if;
  end loop;

  for r in select id,creator_id from public.ua_quest_pages loop
    perform public.ua_record_player_progress_event(r.creator_id,'quest.first_created','quest-created:' || r.id::text,'{}'::jsonb);
    perform public.ua_record_player_progress_event(r.creator_id,'quest.created','quest-created:' || r.id::text,'{}'::jsonb);
  end loop;

  for r in select id,submitted_by,status from public.ua_quest_sidequest_suggestions loop
    perform public.ua_record_player_progress_event(r.submitted_by,'sidequest.first_proposed','sidequest-proposed:' || r.id::text,'{}'::jsonb);
    if r.status = 'approved' then
      perform public.ua_record_player_progress_event(r.submitted_by,'sidequest.first_accepted','sidequest-accepted:' || r.id::text,'{}'::jsonb);
      perform public.ua_record_player_progress_event(r.submitted_by,'sidequest.first_created','sidequest-created:' || r.id::text,'{}'::jsonb);
    end if;
  end loop;

  for r in select id,host_id from public.ua_quest_party_rooms where room_type='custom' and host_id is not null loop
    perform public.ua_record_player_progress_event(r.host_id,'party.first_created','party-created:' || r.id::text,'{}'::jsonb);
    perform public.ua_record_player_progress_event(r.host_id,'party.hosted','party-created:' || r.id::text,'{}'::jsonb);
  end loop;
  for r in select id,room_id,player_id from public.ua_quest_party_members where status='accepted' loop
    perform public.ua_record_player_progress_event(r.player_id,'party.first_joined','party-joined:' || r.id::text,'{}'::jsonb);
    perform public.ua_record_player_progress_event(r.player_id,'quest.first_join','quest-party-joined:' || r.id::text,'{}'::jsonb);
  end loop;
  for r in
    select room.id as room_id, room.quest_id, member.player_id
    from public.ua_quest_party_rooms room
    join public.ua_quest_party_members member on member.room_id=room.id and member.status='accepted'
    where room.status='started'
  loop
    perform public.ua_record_player_progress_event(r.player_id,'party.sessions',
      'party-session:' || r.room_id::text || ':' || r.player_id::text,
      jsonb_build_object('room_id',r.room_id,'quest_id',r.quest_id));
  end loop;
  for r in select id,sender_id from public.ua_quest_party_messages loop
    perform public.ua_record_player_progress_event(r.sender_id,'party.first_message','party-message:' || r.id::text,'{}'::jsonb);
  end loop;

  for r in select id,owner_id from public.guilds loop
    perform public.ua_record_player_progress_event(r.owner_id,'guild.first_created','guild-created:' || r.id::text,'{}'::jsonb);
  end loop;
  for r in select id,user_id,role,accepted_invite_id from public.guild_memberships where status='active' loop
    perform public.ua_record_player_progress_event(r.user_id,'guild.first_joined','guild-joined:' || r.id::text,'{}'::jsonb);
    perform public.ua_record_player_progress_event(r.user_id,'guild.joined','guild-joined:' || r.id::text,'{}'::jsonb);
    if r.role = 'steward' then
      perform public.ua_record_player_progress_event(r.user_id,'guild.first_steward','guild-steward:' || r.id::text,'{}'::jsonb);
    end if;
    if r.accepted_invite_id is not null then
      perform public.ua_record_player_progress_event(
        (select created_by from public.guild_invites where id=r.accepted_invite_id and created_by <> r.user_id),
        'guild.invite_accepted',
        'guild-invite-accepted:' || r.accepted_invite_id::text || ':' || r.user_id::text,
        jsonb_build_object('member_id',r.user_id)
      );
    end if;
  end loop;

  for r in select id,sender_id,recipient_id from public.direct_messages loop
    v_pair_key := least(r.sender_id::text,r.recipient_id::text) || ':' || greatest(r.sender_id::text,r.recipient_id::text);
    perform public.ua_record_player_progress_event(r.sender_id,'communication.first_dm','direct-message:' || r.id::text,'{}'::jsonb);
    perform public.ua_record_player_progress_event(r.sender_id,'communication.players','dm-partner:' || v_pair_key,'{}'::jsonb);
    perform public.ua_record_player_progress_event(r.recipient_id,'communication.players','dm-partner:' || v_pair_key,'{}'::jsonb);
  end loop;

  for r in select id,author_id from public.forum_topics loop
    perform public.ua_record_player_progress_event(r.author_id,'communication.first_topic','forum-topic:' || r.id::text,'{}'::jsonb);
  end loop;
  for r in
    select post.id,post.topic_id,post.author_id
    from public.forum_posts post
    where exists (select 1 from public.forum_posts prior where prior.topic_id=post.topic_id and (prior.created_at,prior.id)<(post.created_at,post.id))
  loop
    perform public.ua_record_player_progress_event(r.author_id,'communication.first_reply','forum-reply:' || r.id::text,'{}'::jsonb);
  end loop;

  for r in select id,created_by from public.group_conversations loop
    perform public.ua_record_player_progress_event(
      r.created_by,'communication.first_group_conversation',
      'group-conversation:' || r.id::text,'{}'::jsonb
    );
  end loop;
  for r in
    select message.id,message.conversation_id,message.sender_id,member.user_id as partner_id
    from public.group_messages message
    join public.group_conversation_members member
      on member.conversation_id=message.conversation_id and member.user_id<>message.sender_id
    order by message.created_at,message.id,member.user_id
  loop
    perform public.ua_record_player_progress_event(
      r.sender_id,'communication.first_group_message',
      'group-message:' || r.id::text,'{}'::jsonb
    );
    v_pair_key := least(r.sender_id::text,r.partner_id::text) || ':' ||
                  greatest(r.sender_id::text,r.partner_id::text);
    perform public.ua_record_player_progress_event(
      r.sender_id,'communication.players','dm-partner:' || v_pair_key,
      jsonb_build_object('conversation_id',r.conversation_id,'group_message_id',r.id)
    );
  end loop;

  for r in select id,author_id from public.player_posts loop
    perform public.ua_record_player_progress_event(r.author_id,'player.first_update','player-post:' || r.id::text,'{}'::jsonb);
    perform public.ua_record_player_progress_event(r.author_id,'player.updates','player-post:' || r.id::text,'{}'::jsonb);
  end loop;
  for r in
    select reaction.post_id,reaction.user_id,reaction.reaction,post.author_id
    from public.player_post_reactions reaction
    join public.player_posts post on post.id=reaction.post_id
    where reaction.user_id <> post.author_id
  loop
    perform public.ua_record_player_progress_event(
      r.user_id,'player.first_reaction',
      'player-reaction:' || r.post_id::text || ':' || r.user_id::text,
      jsonb_build_object('post_id',r.post_id,'reaction',r.reaction)
    );
  end loop;

  for r in select follower_id,followed_id from public.player_follows loop
    perform public.ua_record_player_progress_event(r.follower_id,'social.first_follow',
      'player-follow:' || r.follower_id::text || ':' || r.followed_id::text,'{}'::jsonb);
    perform public.ua_record_player_progress_event(r.followed_id,'social.first_follower',
      'player-follower:' || r.follower_id::text || ':' || r.followed_id::text,'{}'::jsonb);
    perform public.ua_record_player_progress_event(r.followed_id,'social.followers',
      'player-follower:' || r.follower_id::text || ':' || r.followed_id::text,'{}'::jsonb);
  end loop;
end;
$ua_progress_backfill$;

-- Per-player audit: a non-zero missing count means an award failed to complete its
-- expected XP or notification side effect. This is safe for a player to call themselves.
create or replace function public.ua_my_progress_integrity()
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_player uuid := auth.uid(); v_result jsonb;
begin
  if v_player is null then raise exception 'Sign in to inspect progress integrity.'; end if;
  select jsonb_build_object(
    'progress_events', (select count(*) from public.ua_player_progress_events where player_id = v_player),
    'achievement_awards', (select count(*) from public.ua_player_achievements where player_id = v_player),
    'opportunity_awards', (select count(*) from public.ua_player_opportunity_awards where player_id = v_player),
    'xp_entries', (select count(*) from public.ua_xp_ledger where player_id = v_player),
    'achievements_missing_xp', (
      select count(*) from public.ua_player_achievements a
      join public.ua_achievement_definitions d using (achievement_key)
      where a.player_id = v_player and d.xp_reward > 0
        and not exists (select 1 from public.ua_xp_ledger x where x.player_id = a.player_id and x.source_event = 'achievement:' || a.id::text)
    ),
    'achievements_xp_mismatch', (
      select count(*) from public.ua_player_achievements a
      join public.ua_achievement_definitions d using (achievement_key)
      left join public.ua_xp_ledger x
        on x.player_id=a.player_id and x.source_event='achievement:' || a.id::text
      where a.player_id=v_player and d.xp_reward > 0
        and (x.id is null or x.amount <> d.xp_reward)
    ),
    'achievements_missing_prompt', (
      select count(*) from public.ua_player_achievements a
      where a.player_id = v_player
        and not exists (select 1 from public.platform_notifications n where n.user_id = a.player_id and n.event_type = 'player_award' and n.payload->>'source_event' = 'achievement:' || a.id::text)
    ),
    'opportunities_missing_xp', (
      select count(*) from public.ua_player_opportunity_awards a
      join public.ua_opportunity_definitions d using (opportunity_key)
      where a.player_id = v_player and d.xp_reward > 0
        and not exists (select 1 from public.ua_xp_ledger x where x.player_id = a.player_id and x.source_event = 'opportunity-award:' || a.id::text)
    ),
    'opportunities_xp_mismatch', (
      select count(*) from public.ua_player_opportunity_awards a
      join public.ua_opportunity_definitions d using (opportunity_key)
      left join public.ua_xp_ledger x
        on x.player_id=a.player_id and x.source_event='opportunity-award:' || a.id::text
      where a.player_id=v_player and d.xp_reward > 0
        and (x.id is null or x.amount <> d.xp_reward)
    ),
    'duplicate_award_prompts', (
      select count(*) from (
        select payload->>'source_event' as source_event
        from public.platform_notifications
        where user_id=v_player and event_type='player_award'
          and payload->>'source_event' is not null
        group by payload->>'source_event'
        having count(*) > 1
      ) duplicates
    ),
    'opportunities_missing_prompt', (
      select count(*) from public.ua_player_opportunity_awards a
      where a.player_id = v_player
        and not exists (select 1 from public.platform_notifications n where n.user_id = a.player_id and n.event_type = 'player_award' and n.payload->>'source_event' = 'opportunity:' || a.id::text)
    )
  ) into v_result;
  return v_result;
end;
$$;
revoke all on function public.ua_my_progress_integrity() from public, anon;
grant execute on function public.ua_my_progress_integrity() to authenticated;
