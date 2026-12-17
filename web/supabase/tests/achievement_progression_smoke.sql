-- End-to-end achievement/opportunity regression test.
-- Run in the Supabase SQL Editor after migrations 202612170001 through 202612170007.
-- All fixtures are created inside one transaction and rolled back at the end.
begin;
set local search_path = public, extensions, pg_temp;

do $ua_progress_smoke$
declare
  v_player uuid := gen_random_uuid();
  v_friend uuid;
  v_friends uuid[] := array[]::uuid[];
  v_quest uuid;
  v_sidequest uuid;
  v_room uuid;
  v_guild uuid;
  v_forum uuid;
  v_group uuid;
  v_i integer;
  v_integrity jsonb;
  v_event_count integer;
  v_token text := 'ua-smoke-invite-' || gen_random_uuid()::text;
begin
  insert into auth.users
    (id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
  values
    (v_player,'authenticated','authenticated','ua-smoke-' || v_player::text || '@example.invalid','',
     now(),'{"provider":"email","providers":["email"]}'::jsonb,'{"display_name":"Player"}'::jsonb,now(),now());

  for v_i in 1..10 loop
    v_friend := gen_random_uuid();
    insert into auth.users
      (id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
    values
      (v_friend,'authenticated','authenticated','ua-smoke-' || v_friend::text || '@example.invalid','',
       now(),'{"provider":"email","providers":["email"]}'::jsonb,'{"display_name":"Smoke Friend"}'::jsonb,now(),now());
    v_friends := array_append(v_friends,v_friend);
  end loop;

  update public.profiles
  set display_name='Progress Test Player', handle='smoke_' || left(replace(v_player::text,'-',''),12),
      avatar_path='smoke/avatar.png', bio='A temporary regression-test profile.'
  where id=v_player;

  insert into public.ua_opportunity_definitions
    (opportunity_key,category,title,description,xp_reward,trigger_event,is_live)
  values
    ('smoke_opportunity','Test','Smoke Test Opportunity','Awarded by the first quest-created event.',13,'quest.first_created',true)
  on conflict (opportunity_key) do update
    set title=excluded.title,description=excluded.description,xp_reward=excluded.xp_reward,
        trigger_event=excluded.trigger_event,is_live=true;

  for v_i in 1..5 loop
    insert into public.ua_quest_pages(creator_id,title,description,status)
    values(v_player,'Smoke Quest ' || v_i,'A temporary quest used to verify progression capture.','draft')
    returning id into v_quest;
  end loop;

  if ((
    select count(*) from public.ua_quest_sidequest_suggestions
    where submitted_by=v_player
      and name='Create a mini-game for this quest'
      and status='approved'
  ) <> 5 then
    raise exception 'Each newly created Quest must receive one immediately available default mini-game side quest.';
  end if;

  insert into public.ua_quest_sidequest_suggestions
    (quest_id,submitted_by,body,name,description)
  values(v_quest,v_player,'A temporary side quest proposal for regression testing.',
         'Smoke Side Quest','A temporary side quest used only by this rollback test.')
  returning id into v_sidequest;
  update public.ua_quest_sidequest_suggestions set status='approved' where id=v_sidequest;

  for v_i in 1..5 loop
    insert into public.ua_quest_party_rooms
      (quest_id,host_id,room_type,name,visibility,admission,capacity)
    values(v_quest,v_player,'custom','Smoke Party ' || v_i,'public','open',3)
    returning id into v_room;
    insert into public.ua_quest_party_members(room_id,player_id,status)
    values(v_room,v_player,'accepted');
    if v_i=1 then
      insert into public.ua_quest_party_messages(room_id,quest_id,sender_id,body)
      values(v_room,v_quest,v_player,'Testing party chat progress.');
    end if;
    update public.ua_quest_party_rooms set status='started',started_at=now() where id=v_room;
  end loop;

  for v_i in 1..3 loop
    insert into public.guilds(owner_id,name,slug,tagline,purpose)
    values(v_player,'Smoke Guild ' || v_i,'smoke-guild-' || v_i,
           'A temporary test guild','A temporary guild created only to verify progress capture.')
    returning id into v_guild;
    insert into public.guild_memberships(guild_id,user_id,role,status)
    values(v_guild,v_player,case when v_i=1 then 'steward' else 'member' end,'active');
  end loop;

  insert into public.guild_invites(guild_id,created_by,token_hash)
  values(v_guild,v_player,encode(digest(v_token,'sha256'),'hex'));

  perform set_config('request.jwt.claim.sub',v_friends[1]::text,true);
  perform public.ua_join_guild_by_invite(v_token);
  perform set_config('request.jwt.claim.sub',v_player::text,true);

  for v_i in 1..5 loop
    insert into public.direct_messages(sender_id,recipient_id,body)
    values(v_player,v_friends[v_i],'Testing one distinct conversation partner.');
  end loop;

  insert into public.group_conversations(name,created_by)
  values('Smoke Group Conversation',v_player)
  returning id into v_group;
  insert into public.group_conversation_members(conversation_id,user_id,role)
  values(v_group,v_player,'owner'),(v_group,v_friends[1],'member');
  insert into public.group_messages(conversation_id,sender_id,body)
  values(v_group,v_player,'Testing group-message progression.');

  insert into public.communication_forums(created_by,name,description,access_mode)
  values(v_player,'Smoke Forum','Temporary forum for progression regression testing.','public')
  returning id into v_forum;
  insert into public.forum_topics(forum_id,author_id,title)
  values(v_forum,v_player,'Smoke discussion');
  -- The topic trigger is independent from the opening post.
  insert into public.forum_posts(topic_id,author_id,body)
  select id,v_player,'Opening post for the smoke test.'
  from public.forum_topics where forum_id=v_forum;
  insert into public.forum_posts(topic_id,author_id,body)
  select id,v_friends[1],'A reply from another test player.'
  from public.forum_topics where forum_id=v_forum;
  insert into public.forum_posts(topic_id,author_id,body)
  select id,v_player,'A follow-up reply from the original player.'
  from public.forum_topics where forum_id=v_forum;

  for v_i in 1..10 loop
    insert into public.player_follows(follower_id,followed_id)
    values(v_friends[v_i],v_player);
  end loop;

  for v_i in 1..10 loop
    insert into public.player_posts(author_id,body)
    values(v_player,'Temporary player update ' || v_i);
  end loop;
  insert into public.player_posts(author_id,body)
  values(v_friends[1],'A friend update to react to.');
  insert into public.player_post_reactions(post_id,user_id,reaction)
  select id,v_player,'up' from public.player_posts
  where author_id=v_friends[1] order by created_at desc limit 1;

  -- Replaying the same source event must be a no-op.
  if public.ua_record_player_progress_event(
    v_player,'quest.created','quest-created:' || v_quest::text,'{}'::jsonb
  ) then
    raise exception 'Duplicate source event was incorrectly accepted.';
  end if;

  select count(*) into v_event_count
  from public.ua_player_progress_events
  where player_id=v_player and event_key='quest.created';
  if v_event_count <> 5 then
    raise exception 'Expected 5 distinct quest-created events; found %.',v_event_count;
  end if;

  if not exists (
    select 1 from public.ua_player_achievements
    where player_id=v_player and achievement_key in (
      'first_arrival','claimed_identity','claimed_handle','profile_portrait','profile_story','profile_complete',
      'first_update','updates_10','first_reaction','first_group_conversation','first_group_message',
      'first_quest_created','quests_created_5','first_quest_join',
      'first_sidequest_proposed','first_sidequest_accepted','first_sidequest_created',
      'first_party_created','first_party_joined','party_host_5','party_sessions_5','first_party_message',
      'first_guild_created','first_guild_joined','guilds_joined_3','guild_steward','guild_invite_accepted',
      'first_direct_message','conversations_5','first_forum_topic','first_forum_reply',
      'first_follower','followers_10'
    ) group by player_id having count(distinct achievement_key) >= 33
  ) then
    raise exception 'One or more expected achievement actions were not awarded.';
  end if;

  if not exists (
    select 1 from public.ua_player_achievements
    where player_id=v_friends[1] and achievement_key='first_follow'
  ) then
    raise exception 'The follower-side follow achievement was not awarded.';
  end if;

  if not exists (
    select 1 from public.ua_player_opportunity_awards
    where player_id=v_player and opportunity_key='smoke_opportunity'
  ) then
    raise exception 'Opportunity was not awarded from its subscribed event.';
  end if;

  perform set_config('request.jwt.claim.sub',v_player::text,true);
  perform set_config('request.jwt.claim.role','authenticated',true);
  v_integrity := public.ua_my_progress_integrity();

  if coalesce((v_integrity->>'achievements_missing_xp')::integer,0) <> 0
     or coalesce((v_integrity->>'achievements_missing_prompt')::integer,0) <> 0
     or coalesce((v_integrity->>'opportunities_missing_xp')::integer,0) <> 0
     or coalesce((v_integrity->>'opportunities_missing_prompt')::integer,0) <> 0
     or coalesce((v_integrity->>'achievements_xp_mismatch')::integer,0) <> 0
     or coalesce((v_integrity->>'opportunities_xp_mismatch')::integer,0) <> 0
     or coalesce((v_integrity->>'duplicate_award_prompts')::integer,0) <> 0 then
    raise exception 'Award side-effect integrity check failed: %',v_integrity;
  end if;

  if not exists (
    select 1 from public.platform_notifications
    where user_id=v_player and event_type='player_award'
  ) then
    raise exception 'No player-facing award prompts were created.';
  end if;
  if not exists (
    select 1 from public.ua_xp_ledger
    where player_id=v_player and amount > 0
  ) then
    raise exception 'No XP ledger entries were created.';
  end if;
end;
$ua_progress_smoke$;

rollback;
