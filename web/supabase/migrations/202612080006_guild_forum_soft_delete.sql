-- Guild forum UX: soft-delete discussions without destroying their history.
alter table public.forum_topics
  add column if not exists deleted_at timestamptz,
  add column if not exists deleted_by uuid references auth.users(id) on delete set null;

create index if not exists forum_topics_active_forum_idx
  on public.forum_topics (forum_id, last_activity_at desc)
  where deleted_at is null;

create or replace function public.ua_delete_forum_topic(p_topic_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $ua_delete_forum_topic$
declare
  v_topic public.forum_topics%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Sign in to manage discussions.';
  end if;

  select * into v_topic
  from public.forum_topics
  where id = p_topic_id and deleted_at is null
  for update;

  if not found then
    raise exception 'Discussion not found or already deleted.';
  end if;

  if v_topic.author_id <> auth.uid()
     and not public.ua_is_forum_manager(v_topic.forum_id) then
    raise exception 'Only the discussion author or Guild originator can delete this discussion.';
  end if;

  update public.forum_topics
  set deleted_at = now(), deleted_by = auth.uid(), updated_at = now()
  where id = p_topic_id;
end;
$ua_delete_forum_topic$;

revoke all on function public.ua_delete_forum_topic(uuid) from public;
grant execute on function public.ua_delete_forum_topic(uuid) to authenticated;
