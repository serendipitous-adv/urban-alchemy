-- Phase 1 / S5: pin the problem-report recipient to an immutable private UUID.
-- Resolve the existing @serendipity account once; fail closed if it is not unique.
create table if not exists ua_private.platform_recipients (
  recipient_key text primary key,
  user_id uuid not null references auth.users(id) on delete restrict
);
alter table ua_private.platform_recipients enable row level security;
revoke all on schema ua_private from public, anon, authenticated;
revoke all on table ua_private.platform_recipients from public, anon, authenticated;

do $pin_problem_report_recipient$
declare
  v_count integer;
  v_recipient uuid;
begin
  -- Preserve the first pinned destination on reapplication, even if the public
  -- handle is later changed.
  select user_id into v_recipient
  from ua_private.platform_recipients
  where recipient_key = 'problem_reports';

  if v_recipient is null then
    select count(*) into v_count
    from public.profiles
    where lower(handle) = 'serendipity';

    select id into v_recipient
    from public.profiles
    where lower(handle) = 'serendipity'
    limit 1;

    if v_count <> 1 or v_recipient is null then
      raise exception 'Cannot secure problem-report routing: exactly one @serendipity profile must exist before this migration is applied.';
    end if;

    insert into ua_private.platform_recipients(recipient_key, user_id)
    values ('problem_reports', v_recipient)
    on conflict (recipient_key) do nothing;
  end if;
end;
$pin_problem_report_recipient$;

create or replace function public.ua_submit_problem_report(
  p_summary text,
  p_details text default null,
  p_error_kind text default null,
  p_error_message text default null,
  p_route text default null,
  p_occurred_at timestamptz default null
) returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_sender uuid := auth.uid();
  v_recipient uuid;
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

  select user_id into v_recipient
  from ua_private.platform_recipients
  where recipient_key = 'problem_reports';

  if v_recipient is null then
    raise exception 'The problem report inbox is not configured.';
  end if;

  if v_recipient = v_sender then
    raise exception 'The problem report inbox cannot receive a report from its owner account.';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_sender::text, 1));

  select count(*) into v_recent_count
  from public.direct_messages
  where sender_id = v_sender
    and recipient_id = v_recipient
    and body like '[UA PROBLEM REPORT]%'
    and created_at > now() - interval '10 minutes';

  if v_recent_count >= 5 then
    raise exception 'Too many reports were sent recently. Please wait a few minutes and try again.';
  end if;

  v_body := concat_ws(pg_catalog.chr(10),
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

revoke all on function public.ua_submit_problem_report(text,text,text,text,text,timestamptz) from public, anon;
grant execute on function public.ua_submit_problem_report(text,text,text,text,text,timestamptz) to authenticated;
