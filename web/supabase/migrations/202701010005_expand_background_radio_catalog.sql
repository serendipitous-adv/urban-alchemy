-- Expand Background Radio to a 16-track CC0 catalog.
-- FMA track pages are stored as the canonical source; a locked-down Edge Function
-- resolves their current CDN fileUrl before playback, avoiding brittle guessed URLs.

alter table public.ua_radio_program_items
  drop constraint if exists ua_radio_program_audio_or_script;

alter table public.ua_radio_program_items
  add constraint ua_radio_program_audio_or_script check (
    (kind = 'music' and script_text is null
      and (
        (audio_url is not null and audio_url ~ '^https://')
        or (audio_url is null and source_url is not null and source_url ~ '^https://freemusicarchive[.]org/music/holiznacc0/public-domain-lofi/')
      )
    )
    or
    (kind = 'dj' and audio_url is null and script_text is not null and char_length(trim(script_text)) between 1 and 1200)
  );

insert into public.ua_radio_program_items
  (kind, title, program_category, creator_name, audio_url, script_text, sort_order,
   is_active, license_code, license_url, source_url, rights_notes, rights_verified_at)
values
  ('music', 'Calm Currents', 'chillhop', 'HoliznaCC0', null, null, 15, true, 'cc0',
   'https://creativecommons.org/publicdomain/zero/1.0/',
   'https://freemusicarchive.org/music/holiznacc0/public-domain-lofi/calm-currents-lofi-relax-calm/',
   'Individual FMA track page identifies this recording as CC0 1.0 Universal.', now()),
  ('music', 'Tokyo Sunset', 'chillhop', 'HoliznaCC0', null, null, 25, true, 'cc0',
   'https://creativecommons.org/publicdomain/zero/1.0/',
   'https://freemusicarchive.org/music/holiznacc0/public-domain-lofi/tokyo-sunset-lofi-peaceful-soft/',
   'Individual FMA track page identifies this recording as CC0 1.0 Universal.', now()),
  ('music', 'Tranquil Mindscape', 'chillhop', 'HoliznaCC0', null, null, 35, true, 'cc0',
   'https://creativecommons.org/publicdomain/zero/1.0/',
   'https://freemusicarchive.org/music/holiznacc0/public-domain-lofi/tranquil-mindscape-lofi-happy-reflection/',
   'Individual FMA track page identifies this recording as CC0 1.0 Universal.', now()),
  ('music', 'Ode To Forgetting', 'chillhop', 'HoliznaCC0', null, null, 45, true, 'cc0',
   'https://creativecommons.org/publicdomain/zero/1.0/',
   'https://freemusicarchive.org/music/holiznacc0/public-domain-lofi/ode-to-forgetting-lofi-chill-relax/',
   'Individual FMA track page identifies this recording as CC0 1.0 Universal.', now()),
  ('music', 'Dreamshifter', 'chillhop', 'HoliznaCC0', null, null, 55, true, 'cc0',
   'https://creativecommons.org/publicdomain/zero/1.0/',
   'https://freemusicarchive.org/music/holiznacc0/public-domain-lofi/dreamshifter-lofi-relaxed-nostalgic/',
   'Individual FMA track page identifies this recording as CC0 1.0 Universal.', now()),
  ('music', 'Ease into Night', 'chillhop', 'HoliznaCC0', null, null, 65, true, 'cc0',
   'https://creativecommons.org/publicdomain/zero/1.0/',
   'https://freemusicarchive.org/music/holiznacc0/public-domain-lofi/ease-into-night-lofi-relax-chill/',
   'Individual FMA track page identifies this recording as CC0 1.0 Universal.', now()),
  ('music', 'Tetrapod', 'chillhop', 'HoliznaCC0', null, null, 75, true, 'cc0',
   'https://creativecommons.org/publicdomain/zero/1.0/',
   'https://freemusicarchive.org/music/holiznacc0/public-domain-lofi/tetrapod-lofi-relaxing-mp3/',
   'Individual FMA track page identifies this recording as CC0 1.0 Universal.', now()),
  ('music', 'Still Life', 'chillhop', 'HoliznaCC0', null, null, 85, true, 'cc0',
   'https://creativecommons.org/publicdomain/zero/1.0/',
   'https://freemusicarchive.org/music/holiznacc0/public-domain-lofi/still-life-lofi-chill-nostalgic/',
   'Individual FMA track page identifies this recording as CC0 1.0 Universal.', now()),
  ('music', 'Shimmer', 'chillhop', 'HoliznaCC0', null, null, 95, true, 'cc0',
   'https://creativecommons.org/publicdomain/zero/1.0/',
   'https://freemusicarchive.org/music/holiznacc0/public-domain-lofi/shimmer-lofi-chill/',
   'Individual FMA track page identifies this recording as CC0 1.0 Universal.', now()),
  ('music', 'Moon Unit', 'chillhop', 'HoliznaCC0', null, null, 105, true, 'cc0',
   'https://creativecommons.org/publicdomain/zero/1.0/',
   'https://freemusicarchive.org/music/holiznacc0/public-domain-lofi/moon-unit-lofi-reflection-dreamy/',
   'Individual FMA track page identifies this recording as CC0 1.0 Universal.', now()),
  ('music', 'Yet Again', 'chillhop', 'HoliznaCC0', null, null, 115, true, 'cc0',
   'https://creativecommons.org/publicdomain/zero/1.0/',
   'https://freemusicarchive.org/music/holiznacc0/public-domain-lofi/yet-again-lofi-peaceful/',
   'Individual FMA track page identifies this recording as CC0 1.0 Universal.', now()),
  ('music', 'Down Time', 'chillhop', 'HoliznaCC0', null, null, 125, true, 'cc0',
   'https://creativecommons.org/publicdomain/zero/1.0/',
   'https://freemusicarchive.org/music/holiznacc0/public-domain-lofi/down-time-lofi-peaceful-mp3/',
   'Individual FMA track page identifies this recording as CC0 1.0 Universal.', now())
on conflict (source_url) where source_url is not null do nothing;
