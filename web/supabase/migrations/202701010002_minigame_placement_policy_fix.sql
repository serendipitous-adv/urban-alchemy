-- Fix the correlated placement reference so it resolves to the outer row.
drop policy if exists "Players can view enabled Quest mini-game placements"
  on public.ua_minigame_quest_placements;
create policy "Players can view enabled Quest mini-game placements"
  on public.ua_minigame_quest_placements for select to authenticated
  using (
    public.ua_is_active_player()
    and is_enabled
    and exists (
      select 1 from public.ua_minigames g
      where g.game_id = public.ua_minigame_quest_placements.game_id
        and g.publication_status = 'published'
    )
  );
