-- Restrict the station to its intended music and spoken-interlude lanes.
-- The original migration has shipped, so apply this forward-only update.

alter table public.ua_radio_program_items
  drop constraint if exists ua_radio_program_items_program_category_check,
  drop constraint if exists ua_radio_program_category_kind;

alter table public.ua_radio_program_items
  add constraint ua_radio_program_items_program_category_check
    check (program_category in ('chillhop', 'dj_interlude')),
  add constraint ua_radio_program_category_kind
    check (
      (kind = 'dj' and program_category = 'dj_interlude')
      or (kind = 'music' and program_category = 'chillhop')
    );
