-- Phase 1 security hardening: group membership, verified publishing/uploads,
-- visitor metric integrity, notification rate limits, report throttling, and CSS-safe media URLs.
-- Apply after the existing 202612 migrations.

begin;

-- S1: A group creator may add members; users may no longer self-insert into
-- an existing conversation. The creator can still add themself when creating it.
drop policy if exists "Creator can add initial group members" on public.group_conversation_members;
create policy "Only group creators can add members"
  on public.group_conversation_members
  for insert to authenticated
  with check (public.is_group_conversation_creator(conversation_id, auth.uid()));

drop policy if exists "Verified players can create groups" on public.group_conversations;
create policy "Verified players can create groups"
  on public.group_conversations
  for insert to authenticated
  with check (created_by = auth.uid() and public.ua_is_verified_player());

-- S2: Public player posts and player-assets uploads require a verified,
-- non-anonymous email account. Keep owner-scoped update/delete policies intact.
drop policy if exists "Players create their own updates" on public.player_posts;
create policy "Verified players create their own updates"
  on public.player_posts
  for insert to authenticated
  with check (author_id = auth.uid() and public.ua_is_verified_player());

drop policy if exists "Players edit their own updates" on public.player_posts;
create policy "Verified players edit their own updates"
  on public.player_posts
  for update to authenticated
  using (author_id = auth.uid() and public.ua_is_verified_player())
  with check (author_id = auth.uid() and public.ua_is_verified_player());

drop policy if exists "Players upload their own player assets" on storage.objects;
create policy "Verified players upload their own player assets"
  on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'player-assets'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.ua_is_verified_player()
  );

drop policy if exists "Players update their own player assets" on storage.objects;
create policy "Verified players update their own player assets"
  on storage.objects
  for update to authenticated
  using (
    bucket_id = 'player-assets'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.ua_is_verified_player()
  )
  with check (
    bucket_id = 'player-assets'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.ua_is_verified_player()
  );


-- Guild and legacy avatar uploads are also publishing surfaces. Require the
-- same verified email-linked identity for new uploads and replacements.
drop policy if exists "Guild owners upload guild assets" on storage.objects;
create policy "Verified guild owners upload guild assets"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'guild-assets'
    and (storage.foldername(name))[2] = auth.uid()::text
    and public.ua_is_guild_owner((storage.foldername(name))[1])
    and public.ua_is_verified_player()
  );

drop policy if exists "Guild owners update guild assets" on storage.objects;
create policy "Verified guild owners update guild assets"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'guild-assets'
    and (storage.foldername(name))[2] = auth.uid()::text
    and public.ua_is_guild_owner((storage.foldername(name))[1])
    and public.ua_is_verified_player()
  )
  with check (
    bucket_id = 'guild-assets'
    and (storage.foldername(name))[2] = auth.uid()::text
    and public.ua_is_guild_owner((storage.foldername(name))[1])
    and public.ua_is_verified_player()
  );

drop policy if exists "Players upload their own avatars" on storage.objects;
create policy "Verified players upload their own avatars"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.ua_is_verified_player()
  );

drop policy if exists "Players update their own avatars" on storage.objects;
create policy "Verified players update their own avatars"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.ua_is_verified_player()
  )
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.ua_is_verified_player()
  );

-- S3: Never trust a caller-supplied IP address. Only use headers populated by
-- the Supabase ingress/proxy; hash immediately and persist no raw address.
create or replace function public.record_site_visit(visitor_ip text)
returns void
language plpgsql
security definer
set search_path = public, ua_private, extensions, pg_temp
as $function$
declare
  request_headers jsonb;
  candidate_ip text;
  normalized_ip inet;
  visitor_secret bytea;
begin
  request_headers := coalesce(
    nullif(current_setting('request.headers', true), '')::jsonb,
    '{}'::jsonb
  );

  candidate_ip := coalesce(
    nullif(trim(request_headers ->> 'cf-connecting-ip'), ''),
    nullif(trim(request_headers ->> 'x-real-ip'), '')
  );

  if candidate_ip is null then return; end if;

  begin
    normalized_ip := candidate_ip::inet;
  exception when invalid_text_representation then
    return;
  end;

  select secret into visitor_secret
  from ua_private.site_visit_salt
  where singleton = true;

  if visitor_secret is null then return; end if;

  insert into public.site_unique_visitors(visitor_hash)
  values (hmac(normalized_ip::text, visitor_secret, 'sha256'))
  on conflict (visitor_hash) do nothing;
end;
$function$;

revoke all on function public.record_site_visit(text) from public;
grant execute on function public.record_site_visit(text) to anon, authenticated;

-- S4: Shared per-sender rate limiting for message-triggered notifications and
-- side-quest proposal notifications. Advisory locks make the limits concurrency-safe.
create or replace function public.ua_enforce_notification_rate_limit()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_sender uuid;
  v_recent integer;
begin
  if tg_table_name = 'ua_quest_sidequest_suggestions' then
    v_sender := new.submitted_by;
    perform pg_advisory_xact_lock(hashtextextended('sidequest:' || v_sender::text, 0));
    select count(*) into v_recent
    from public.ua_quest_sidequest_suggestions
    where submitted_by = v_sender
      and created_at > now() - interval '10 minutes';
    if v_recent >= 5 then
      raise exception 'Too many side-quest proposals. Please wait before submitting another.';
    end if;
  else
    v_sender := new.sender_id;
    perform pg_advisory_xact_lock(hashtextextended(tg_table_name || ':' || v_sender::text, 0));

    if tg_table_name = 'group_messages' then
      select count(*) into v_recent from public.group_messages
      where sender_id = v_sender and created_at > now() - interval '1 minute';
    elsif tg_table_name = 'direct_messages' then
      select count(*) into v_recent from public.direct_messages
      where sender_id = v_sender and created_at > now() - interval '1 minute';
    elsif tg_table_name = 'ua_quest_party_messages' then
      select count(*) into v_recent from public.ua_quest_party_messages
      where sender_id = v_sender and created_at > now() - interval '1 minute';
    else
      raise exception 'Unsupported notification rate-limit target.';
    end if;

    if v_recent >= 20 then
      raise exception 'You are sending messages too quickly. Please wait a minute and try again.';
    end if;
  end if;

  return new;
end;
$function$;

revoke all on function public.ua_enforce_notification_rate_limit() from public, anon, authenticated;

drop trigger if exists ua_rate_limit_group_messages on public.group_messages;
create trigger ua_rate_limit_group_messages
before insert on public.group_messages
for each row execute function public.ua_enforce_notification_rate_limit();

drop trigger if exists ua_rate_limit_direct_messages on public.direct_messages;
create trigger ua_rate_limit_direct_messages
before insert on public.direct_messages
for each row execute function public.ua_enforce_notification_rate_limit();

drop trigger if exists ua_rate_limit_party_messages on public.ua_quest_party_messages;
create trigger ua_rate_limit_party_messages
before insert on public.ua_quest_party_messages
for each row execute function public.ua_enforce_notification_rate_limit();

drop trigger if exists ua_rate_limit_sidequest_suggestions on public.ua_quest_sidequest_suggestions;
create trigger ua_rate_limit_sidequest_suggestions
before insert on public.ua_quest_sidequest_suggestions
for each row execute function public.ua_enforce_notification_rate_limit();

-- S5: Serialize report submissions so concurrent requests cannot race past
-- the existing five-per-ten-minute sender limit.
create or replace function public.ua_submit_problem_report(
  p_summary text,
  p_details text default null,
  p_error_kind text default null,
  p_error_message text default null,
  p_route text default null,
  p_occurred_at timestamptz default null
)
returns uuid
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $function$
declare
  v_sender uuid := auth.uid();
  v_recipient uuid;
  v_recipient_count integer;
  v_recent_count integer;
  v_body text;
  v_message_id uuid;
begin
  if v_sender is null then
    raise exception 'A player session is required to submit a problem report.';
  end if;
  if length(trim(coalesce(p_summary, ''))) not between 1 and 160 then
    raise exception 'Problem report summary must contain 1–160 characters.';
  end if;

  select count(*) into v_recipient_count
  from public.profiles where lower(handle) = 'serendipity';
  if v_recipient_count = 1 then
    select id into v_recipient from public.profiles
    where lower(handle) = 'serendipity' limit 1;
  end if;
  if v_recipient_count <> 1 or v_recipient is null then
    raise exception 'The problem report inbox is not configured.';
  end if;
  if v_recipient = v_sender then
    raise exception 'The problem report inbox cannot receive a report from its owner account.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('problem-report:' || v_sender::text, 0));
  select count(*) into v_recent_count
  from public.direct_messages
  where sender_id = v_sender
    and recipient_id = v_recipient
    and body like '[UA PROBLEM REPORT]%'
    and created_at > now() - interval '10 minutes';
  if v_recent_count >= 5 then
    raise exception 'Too many reports were sent recently. Please wait a few minutes and try again.';
  end if;

  v_body := concat_ws(E'\n',
    '[UA PROBLEM REPORT]',
    'Summary: ' || left(trim(p_summary), 160),
    case when nullif(trim(coalesce(p_details, '')), '') is not null then 'Player notes: ' || left(trim(p_details), 1000) end,
    'Area: ' || left(coalesce(nullif(trim(p_route), ''), 'Unknown'), 180),
    'Category: ' || left(coalesce(nullif(trim(p_error_kind), ''), 'PLAYER SUBMITTED'), 60),
    case when nullif(trim(coalesce(p_error_message, '')), '') is not null then 'Technical detail: ' || left(trim(p_error_message), 240) end,
    'Occurred: ' || coalesce(p_occurred_at::text, now()::text)
  );

  insert into public.direct_messages(sender_id, recipient_id, body)
  values (v_sender, v_recipient, left(v_body, 4000))
  returning id into v_message_id;
  return v_message_id;
end;
$function$;

revoke all on function public.ua_submit_problem_report(text, text, text, text, text, timestamptz) from public, anon;
grant execute on function public.ua_submit_problem_report(text, text, text, text, text, timestamptz) to authenticated;

commit;
