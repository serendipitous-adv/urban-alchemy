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

-- Hide soft-deleted discussions and their posts through RLS as well as client queries.
drop policy if exists "Readable topics follow forum access" on public.forum_topics;
create policy "Readable topics follow forum access"
on public.forum_topics for select to anon, authenticated
using (deleted_at is null and public.ua_can_access_forum(forum_id));

drop policy if exists "Readable posts follow forum access" on public.forum_posts;
create policy "Readable posts follow forum access"
on public.forum_posts for select to anon, authenticated
using (
  exists (
    select 1 from public.forum_topics t
    where t.id = topic_id
      and t.deleted_at is null
      and public.ua_can_access_forum(t.forum_id)
  )
);

drop policy if exists "Verified players reply to accessible open topics" on public.forum_posts;
create policy "Verified players reply to accessible open topics"
on public.forum_posts for insert to authenticated
with check (
  author_id = auth.uid()
  and exists (
    select 1 from public.forum_topics t
    where t.id = topic_id
      and t.status = 'open'
      and t.deleted_at is null
      and public.ua_can_post_to_forum(t.forum_id)
  )
);
