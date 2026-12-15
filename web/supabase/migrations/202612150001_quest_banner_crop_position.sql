-- Persist a shared focal position for rectangular Quest banner crops.
alter table public.ua_quest_pages
  add column if not exists banner_position_x integer not null default 50
    check (banner_position_x between 0 and 100),
  add column if not exists banner_position_y integer not null default 50
    check (banner_position_y between 0 and 100);
