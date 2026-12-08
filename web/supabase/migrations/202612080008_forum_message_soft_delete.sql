-- Communications: allow authors to soft-delete their own forum messages.
-- Deleted posts disappear from normal reads while remaining available for moderation.

alter table public.forum_posts
  add column if not exists deleted_at timestamptz,
  add column if not exists deleted_by uuid references auth.users(id) on delete set null;

create index if not exists forum_posts_topic_visible_idx
  on public.forum_posts (topic_id, created_at asc)
  where deleted_at is null;

create or replace function public.ua_delete_forum_post(p_post_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $ua_delete_forum_post$
declare
  v_post public.forum_posts%rowtype;
  v_topic public.forum_topics%rowtype;
begin
  if auth.uid() is null or not public.ua_is_verified_player() then
    raise exception 'A verified email-linked player account is required to delete a message.';
  end if;

  select * into v_post
  from public.forum_posts
  where id = p_post_id
  for update;

  if not found then
    raise exception 'Message not found.';
  end if;

  if v_post.author_id <> auth.uid() then
    raise exception 'You can only delete your own messages.';
  end if;

  if v_post.deleted_at is not null then
    raise exception 'This message has already been deleted.';
  end if;

  select * into v_topic
  from public.forum_topics
  where id = v_post.topic_id;

  if not found or v_topic.deleted_at is not null
     or not public.ua_can_access_forum(v_topic.forum_id) then
    raise exception 'This discussion is no longer available.';
  end if;

  update public.forum_posts
  set deleted_at = now(), deleted_by = auth.uid(), updated_at = now()
  where id = p_post_id;
end;
$ua_delete_forum_post$;

revoke all on function public.ua_delete_forum_post(uuid) from public;
grant execute on function public.ua_delete_forum_post(uuid) to authenticated;

-- Deleted messages are hidden from all ordinary forum reads, including direct queries.
drop policy if exists "Readable posts follow forum access" on public.forum_posts;
create policy "Readable posts follow forum access"
on public.forum_posts for select to anon, authenticated
using (
  deleted_at is null
  and exists (
    select 1 from public.forum_topics t
    where t.id = topic_id
      and t.deleted_at is null
      and public.ua_can_access_forum(t.forum_id)
  )
);
