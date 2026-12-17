-- Notify the owning Quest creator whenever a player proposes a side quest.
-- The trigger runs in the database so notifications cannot be skipped by a client.
create or replace function public.ua_notify_quest_sidequest_proposal()
returns trigger
language plpgsql
security definer
set search_path = public
as $function$
declare
  v_creator_id uuid;
  v_quest_title text;
begin
  select q.creator_id, q.title
    into v_creator_id, v_quest_title
  from public.ua_quest_pages q
  where q.id = new.quest_id;

  -- Do not send a creator a notification for their own proposal.
  if v_creator_id is not null and v_creator_id <> new.submitted_by then
    insert into public.platform_notifications (
      user_id,
      actor_id,
      module_key,
      event_type,
      title,
      body,
      href,
      payload
    ) values (
      v_creator_id,
      new.submitted_by,
      'quests',
      'sidequest_proposed',
      'New side quest suggestion',
      format('%s was proposed for your Quest "%s".', new.name, v_quest_title),
      '#/quests',
      jsonb_build_object(
        'quest_id', new.quest_id,
        'quest_title', v_quest_title,
        'sidequest_id', new.id,
        'sidequest_name', new.name
      )
    );
  end if;

  return new;
end;
$function$;

drop trigger if exists ua_quest_sidequest_proposal_notification
  on public.ua_quest_sidequest_suggestions;

create trigger ua_quest_sidequest_proposal_notification
  after insert on public.ua_quest_sidequest_suggestions
  for each row
  execute function public.ua_notify_quest_sidequest_proposal();

revoke all on function public.ua_notify_quest_sidequest_proposal() from public, anon, authenticated;
