-- Flexible quest participation and location context.
-- Keeps the legacy quest_type field for compatibility while removing the
-- former one-player/three-player ceiling. Detailed rules live in JSON config.

alter table public.quests
  drop constraint if exists quests_participant_count_check,
  drop constraint if exists quests_type_participant_count_check;

alter table public.quests
  alter column participant_count type integer using participant_count::integer,
  add constraint quests_participant_count_positive check (participant_count >= 1),
  add column if not exists participation_config jsonb not null
    default '{"mode":"solo","minimum":1,"maximum":1,"team_count":null,"players_per_team":null}'::jsonb
    check (jsonb_typeof(participation_config) = 'object'),
  add column if not exists location_config jsonb not null
    default '{"scope":"anywhere"}'::jsonb
    check (jsonb_typeof(location_config) = 'object');

comment on column public.quests.participant_count is
  'Legacy-compatible expected participant total; no fixed three-player ceiling.';
comment on column public.quests.participation_config is
  'Flexible participation rules, including open groups and arbitrary team structures.';
comment on column public.quests.location_config is
  'Optional spatial scope: anywhere, online, place, route, or area.';
