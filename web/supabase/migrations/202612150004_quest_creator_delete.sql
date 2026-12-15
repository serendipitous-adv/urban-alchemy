-- Allow only the authenticated creator to permanently delete their Quest page.
-- Side-quest suggestions are removed by the existing ON DELETE CASCADE foreign key.
drop policy if exists "Creators can delete their own Quest pages" on public.ua_quest_pages;
create policy "Creators can delete their own Quest pages"
  on public.ua_quest_pages for delete to authenticated
  using (creator_id = auth.uid());

grant delete on public.ua_quest_pages to authenticated;
