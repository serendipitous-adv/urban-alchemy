-- Make Guild asset ownership checks independent of Guild row visibility RLS.
-- The helper reveals only whether the caller owns the supplied Guild ID.
create or replace function public.ua_is_guild_owner(p_guild_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.guilds g
    where g.id::text = p_guild_id
      and g.owner_id = auth.uid()
  );
$$;

revoke all on function public.ua_is_guild_owner(text) from public;
grant execute on function public.ua_is_guild_owner(text) to authenticated;

drop policy if exists "Guild owners upload guild assets" on storage.objects;
create policy "Guild owners upload guild assets"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'guild-assets'
    and (storage.foldername(name))[2] = auth.uid()::text
    and public.ua_is_guild_owner((storage.foldername(name))[1])
  );

drop policy if exists "Guild owners update guild assets" on storage.objects;
create policy "Guild owners update guild assets"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'guild-assets'
    and (storage.foldername(name))[2] = auth.uid()::text
    and public.ua_is_guild_owner((storage.foldername(name))[1])
  )
  with check (
    bucket_id = 'guild-assets'
    and (storage.foldername(name))[2] = auth.uid()::text
    and public.ua_is_guild_owner((storage.foldername(name))[1])
  );

drop policy if exists "Guild owners delete guild assets" on storage.objects;
create policy "Guild owners delete guild assets"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'guild-assets'
    and (storage.foldername(name))[2] = auth.uid()::text
    and public.ua_is_guild_owner((storage.foldername(name))[1])
  );
