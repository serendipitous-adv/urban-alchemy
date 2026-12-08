-- Guild home, editable identity, and managed visual assets.
-- Extends the existing canonical Guild entity; no parallel organization tables.
alter table public.guilds
  add column if not exists profile_image_path text,
  add column if not exists cover_image_path text;

-- Active members can see the membership roster for their own Guild.
drop policy if exists "Guild members can view their guild roster" on public.guild_memberships;
create policy "Guild members can view their guild roster"
  on public.guild_memberships for select to authenticated
  using (
    exists (
      select 1 from public.guild_memberships own
      where own.guild_id = guild_memberships.guild_id
        and own.user_id = auth.uid()
        and own.status = 'active'
    )
  );

-- A single public asset bucket; writes are scoped to the owning Guild.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('guild-assets', 'guild-assets', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

drop policy if exists "Guild owners upload guild assets" on storage.objects;
create policy "Guild owners upload guild assets"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'guild-assets'
    and (storage.foldername(name))[1] ~* '^[0-9a-f-]{36}$'
    and (storage.foldername(name))[2] = auth.uid()::text
    and exists (
      select 1 from public.guilds g
      where g.id::text = (storage.foldername(name))[1]
        and g.owner_id = auth.uid()
    )
  );

drop policy if exists "Guild owners update guild assets" on storage.objects;
create policy "Guild owners update guild assets"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'guild-assets'
    and (storage.foldername(name))[2] = auth.uid()::text
    and exists (
      select 1 from public.guilds g
      where g.id::text = (storage.foldername(name))[1]
        and g.owner_id = auth.uid()
    )
  )
  with check (
    bucket_id = 'guild-assets'
    and (storage.foldername(name))[2] = auth.uid()::text
    and exists (
      select 1 from public.guilds g
      where g.id::text = (storage.foldername(name))[1]
        and g.owner_id = auth.uid()
    )
  );

drop policy if exists "Guild owners delete guild assets" on storage.objects;
create policy "Guild owners delete guild assets"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'guild-assets'
    and (storage.foldername(name))[2] = auth.uid()::text
    and exists (
      select 1 from public.guilds g
      where g.id::text = (storage.foldername(name))[1]
        and g.owner_id = auth.uid()
    )
  );
