-- Populate Background Radio with a small, working CC0 chill-hop rotation
-- and original spoken interludes. Music links point directly to FMA-hosted MP3s;
-- each track page identifies the creator's CC0 1.0 dedication.

alter table public.ua_radio_program_items
  add column if not exists script_text text;

alter table public.ua_radio_program_items
  alter column audio_url drop not null;

alter table public.ua_radio_program_items
  drop constraint if exists ua_radio_program_items_audio_url_check;

alter table public.ua_radio_program_items
  add constraint ua_radio_program_audio_or_script check (
    (kind = 'music' and audio_url is not null and audio_url ~ '^https://' and script_text is null)
    or
    (kind = 'dj' and audio_url is null and script_text is not null and char_length(trim(script_text)) between 1 and 1200)
  );

create unique index if not exists ua_radio_program_source_url_uidx
  on public.ua_radio_program_items (source_url)
  where source_url is not null;

insert into public.ua_radio_program_items
  (kind, title, program_category, creator_name, audio_url, script_text, sort_order,
   is_active, license_code, license_url, source_url, rights_notes, rights_verified_at)
values
  ('music', 'Peaceful Drift', 'chillhop', 'HoliznaCC0',
   'https://files.freemusicarchive.org/storage-freemusicarchive-org/tracks/SQvtLguk6S1VSthv0oXWycoB6ipUS0pt8jzAxxPq.mp3',
   null, 10, true, 'cc0', 'https://creativecommons.org/publicdomain/zero/1.0/',
   'https://freemusicarchive.org/music/holiznacc0/public-domain-lofi/peaceful-drift-lofi-nostalgic-calm/',
   'Track page identifies this recording as CC0 1.0 Universal.', now()),
  ('dj', 'A Little Perspective', 'dj_interlude', 'Urban Alchemy Radio',
   null,
   'Take a breath. You do not have to solve the whole shape of your life today. Sometimes the next small, honest step is enough to change the direction of everything.',
   20, true, 'original', null, null,
   'Original spoken interlude written for Urban Alchemy Background Radio.', now()),
  ('music', 'Theta Frequency', 'chillhop', 'HoliznaCC0',
   'https://files.freemusicarchive.org/storage-freemusicarchive-org/tracks/rSIDyunfJfiKNelwFuwbGKoLj5TO8eHFbdSa1zAb.mp3',
   null, 30, true, 'cc0', 'https://creativecommons.org/publicdomain/zero/1.0/',
   'https://freemusicarchive.org/music/holiznacc0/public-domain-lofi/theta-frequency-lofi-chill-calm/',
   'Track page identifies this recording as CC0 1.0 Universal.', now()),
  ('dj', 'The Space Between', 'dj_interlude', 'Urban Alchemy Radio',
   null,
   'Notice the space between things. The pause before a reply. The quiet after a song. Not every moment needs to be filled. Some things become clearer when we let them breathe.',
   40, true, 'original', null, null,
   'Original spoken interlude written for Urban Alchemy Background Radio.', now()),
  ('music', 'Before Everything', 'chillhop', 'HoliznaCC0',
   'https://files.freemusicarchive.org/storage-freemusicarchive-org/tracks/OBnrMKKYEb6Plx3lJXfnxB3HnIhXFvl0js1TD5Qe.mp3',
   null, 50, true, 'cc0', 'https://creativecommons.org/publicdomain/zero/1.0/',
   'https://freemusicarchive.org/music/holiznacc0/public-domain-lofi/before-everything-lofi-nostalgic-mp3/',
   'Track page identifies this recording as CC0 1.0 Universal.', now()),
  ('dj', 'The Living World', 'dj_interlude', 'Urban Alchemy Radio',
   null,
   'The world is not only something to look at. It is something to participate in. A conversation, a kindness, a curious turn down an unfamiliar street. Small encounters can open surprisingly large doors.',
   60, true, 'original', null, null,
   'Original spoken interlude written for Urban Alchemy Background Radio.', now()),
  ('music', 'Fractured', 'chillhop', 'HoliznaCC0',
   'https://files.freemusicarchive.org/storage-freemusicarchive-org/tracks/OKTeJladHnsapUepN68pWvlah2q7hLd7FlDHO15U.mp3',
   null, 70, true, 'cc0', 'https://creativecommons.org/publicdomain/zero/1.0/',
   'https://freemusicarchive.org/music/holiznacc0/public-domain-lofi/fractured-1/',
   'Track page identifies this recording as CC0 1.0 Universal.', now())
on conflict (source_url) where source_url is not null do nothing;
