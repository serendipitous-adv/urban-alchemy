-- Communications: allow message authors to edit their own forum posts.
-- Editing is performed through a narrow RPC so ownership and validation stay server-enforced.

create or replace function public.ua_edit_forum_post(p_post_id uuid, p_body text)
returns void
language plpgsql
security definer
set search_path = ''
as $ua_edit_forum_post$
declare
  v_post public.forum_posts%rowtype;
  v_topic public.forum_topics%rowtype;
begin
  if auth.uid() is null or not public.ua_is_verified_player() then
    raise exception 'A verified email-linked player account is required to edit a message.';
  end if;

  if char_length(trim(coalesce(p_body, ''))) not between 1 and 10000 then
    raise exception 'Messages must contain between 1 and 10000 characters.';
  end if;

  select * into v_post
  from public.forum_posts
  where id = p_post_id
  for update;

  if not found then
    raise exception 'Message not found.';
  end if;

  if v_post.author_id <> auth.uid() then
    raise exception 'You can only edit your own messages.';
  end if;

  select * into v_topic
  from public.forum_topics
  where id = v_post.topic_id;

  if not found or v_topic.deleted_at is not null
     or not public.ua_can_access_forum(v_topic.forum_id) then
    raise exception 'This discussion is no longer available.';
  end if;

  update public.forum_posts
  set body = trim(p_body), edited_at = now(), updated_at = now()
  where id = p_post_id;
end;
$ua_edit_forum_post$;

revoke all on function public.ua_edit_forum_post(uuid, text) from public;
grant execute on function public.ua_edit_forum_post(uuid, text) to authenticated;
