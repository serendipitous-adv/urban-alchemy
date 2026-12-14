-- Add an optional reusable Quest banner image path.
alter table public.ua_quest_pages add column if not exists banner_path text;
