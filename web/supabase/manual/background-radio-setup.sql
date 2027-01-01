-- Urban Alchemy Background Radio database setup
-- One-time manual deployment helper. Safe to re-run: catalog inserts ignore existing source URLs.
-- Apply in Supabase SQL Editor. This combines migrations 004, 005, and 006 in order.

-- BEGIN web/supabase/migrations/202701010004_expand_background_radio_interludes.sql
-- Refine the station's spoken voice and expand the interlude rotation to six.
-- Keep these original scripts short, spacious, and distinct from one another.

update public.ua_radio_program_items
set script_text = 'Take a breath. You do not have to solve the whole shape of your life today. There is room to begin with one small, honest thing: a question, a kind gesture, a little attention to what is already here. Often the next step becomes visible only after we take it.'
where kind = 'dj' and title = 'A Little Perspective';

update public.ua_radio_program_items
set script_text = 'Notice the space between things. The pause before a reply. The quiet after a song. We are quick to fill every opening, as if silence were something missing. But a little room can change the quality of what follows. Let this moment arrive without asking it to become anything else.'
where kind = 'dj' and title = 'The Space Between';

update public.ua_radio_program_items
set script_text = 'The world is not only something to look at; it is something we take part in. A conversation, a kindness, a curious turn down an unfamiliar street. None of these needs to be extraordinary. Pay attention, and an ordinary day can become a place where something unexpected begins.'
where kind = 'dj' and title = 'The Living World';

insert into public.ua_radio_program_items
  (kind, title, program_category, creator_name, audio_url, script_text, sort_order,
   is_active, license_code, license_url, source_url, rights_notes, rights_verified_at)
values
  ('dj', 'A Wider View', 'dj_interlude', 'Urban Alchemy Radio',
   null,
   'We often mistake the story in our head for the whole landscape. Step back a little. There may be another angle, another person''s experience, another possibility that has not had its turn yet. Curiosity does not require certainty. It only asks us to keep the window open.',
   80, true, 'original', null, null,
   'Original spoken interlude written for Urban Alchemy Background Radio.', now()),
  ('dj', 'The Unfinished', 'dj_interlude', 'Urban Alchemy Radio',
   null,
   'Not everything meaningful arrives finished. Some things are still becoming: a friendship, a practice, a place, a version of yourself. There is no need to force the final shape. Give the unfinished a little patience, and keep making room for what it might become.',
   90, true, 'original', null, null,
   'Original spoken interlude written for Urban Alchemy Background Radio.', now()),
  ('dj', 'Attention Is a Door', 'dj_interlude', 'Urban Alchemy Radio',
   null,
   'Attention is a quiet kind of generosity. To really hear someone. To notice the changing light. To look twice at something familiar. The world offers more than we can take in at once, but what we attend to becomes part of the world we help create.',
   100, true, 'original', null, null,
   'Original spoken interlude written for Urban Alchemy Background Radio.', now());

-- END web/supabase/migrations/202701010004_expand_background_radio_interludes.sql
-- BEGIN web/supabase/migrations/202701010005_expand_background_radio_catalog.sql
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

-- END web/supabase/migrations/202701010005_expand_background_radio_catalog.sql
-- BEGIN web/supabase/migrations/202701010006_expand_background_radio_to_50_tracks.sql
-- Add the curated HoliznaCC0 public-domain catalog.
-- Individual FMA track pages are checked for CC0 1.0 Universal at playback.

alter table public.ua_radio_program_items
  drop constraint if exists ua_radio_program_audio_or_script;

alter table public.ua_radio_program_items
  add constraint ua_radio_program_audio_or_script check (
    (kind = 'music' and script_text is null and (
      (audio_url is not null and audio_url ~ '^https://')
      or (audio_url is null and source_url is not null
        and source_url ~ '^https://freemusicarchive[.]org/music/holiznacc0/')
    ))
    or (kind = 'dj' and audio_url is null and script_text is not null
      and char_length(trim(script_text)) between 1 and 1200)
  );

insert into public.ua_radio_program_items
  (kind,title,program_category,creator_name,audio_url,script_text,sort_order,
   is_active,license_code,license_url,source_url,rights_notes,rights_verified_at)
values
  ('music','One Night In France','chillhop','HoliznaCC0',null,null,210,true,'cc0','https://creativecommons.org/publicdomain/zero/1.0/','https://freemusicarchive.org/music/holiznacc0/public-domain-lofi/one-night-in-france-lofi-nostalgic-chill/','Listed in the artist''s FMA CC0 public-domain credits; playback resolver verifies the individual track page declares CC0 1.0 Universal.',now()),
  ('music','Tokyo Sunset','chillhop','HoliznaCC0',null,null,220,true,'cc0','https://creativecommons.org/publicdomain/zero/1.0/','https://freemusicarchive.org/music/holiznacc0/public-domain-lofi/tokyo-sunset-lofi-peaceful-soft/','Listed in the artist''s FMA CC0 public-domain credits; playback resolver verifies the individual track page declares CC0 1.0 Universal.',now()),
  ('music','Theta Frequency','chillhop','HoliznaCC0',null,null,230,true,'cc0','https://creativecommons.org/publicdomain/zero/1.0/','https://freemusicarchive.org/music/holiznacc0/public-domain-lofi/theta-frequency-lofi-chill-calm/','Listed in the artist''s FMA CC0 public-domain credits; playback resolver verifies the individual track page declares CC0 1.0 Universal.',now()),
  ('music','Lucid','chillhop','HoliznaCC0',null,null,240,true,'cc0','https://creativecommons.org/publicdomain/zero/1.0/','https://freemusicarchive.org/music/holiznacc0/public-domain-lofi/lucid-lofi-dreamy-chill/','Listed in the artist''s FMA CC0 public-domain credits; playback resolver verifies the individual track page declares CC0 1.0 Universal.',now()),
  ('music','Calm Currents','chillhop','HoliznaCC0',null,null,250,true,'cc0','https://creativecommons.org/publicdomain/zero/1.0/','https://freemusicarchive.org/music/holiznacc0/public-domain-lofi/calm-currents-lofi-relax-calm/','Listed in the artist''s FMA CC0 public-domain credits; playback resolver verifies the individual track page declares CC0 1.0 Universal.',now()),
  ('music','Moon Unit','chillhop','HoliznaCC0',null,null,260,true,'cc0','https://creativecommons.org/publicdomain/zero/1.0/','https://freemusicarchive.org/music/holiznacc0/public-domain-lofi/moon-unit-lofi-reflection-dreamy/','Listed in the artist''s FMA CC0 public-domain credits; playback resolver verifies the individual track page declares CC0 1.0 Universal.',now()),
  ('music','Ocean Memory','chillhop','HoliznaCC0',null,null,270,true,'cc0','https://creativecommons.org/publicdomain/zero/1.0/','https://freemusicarchive.org/music/holiznacc0/ocean-memory-lo-fi-chill/ocean-memory/','Listed in the artist''s FMA CC0 public-domain credits; playback resolver verifies the individual track page declares CC0 1.0 Universal.',now()),
  ('music','Washed Up','chillhop','HoliznaCC0',null,null,280,true,'cc0','https://creativecommons.org/publicdomain/zero/1.0/','https://freemusicarchive.org/music/holiznacc0/ocean-memory-lo-fi-chill/washed-up/','Listed in the artist''s FMA CC0 public-domain credits; playback resolver verifies the individual track page declares CC0 1.0 Universal.',now()),
  ('music','Cold (Salt) Water','chillhop','HoliznaCC0',null,null,290,true,'cc0','https://creativecommons.org/publicdomain/zero/1.0/','https://freemusicarchive.org/music/holiznacc0/ocean-memory-lo-fi-chill/cold-salt-water/','Listed in the artist''s FMA CC0 public-domain credits; playback resolver verifies the individual track page declares CC0 1.0 Universal.',now()),
  ('music','Currents We Used to Know','chillhop','HoliznaCC0',null,null,300,true,'cc0','https://creativecommons.org/publicdomain/zero/1.0/','https://freemusicarchive.org/music/holiznacc0/ocean-memory-lo-fi-chill/currents-we-used-to-know/','Listed in the artist''s FMA CC0 public-domain credits; playback resolver verifies the individual track page declares CC0 1.0 Universal.',now()),
  ('music','I Don''t Understand A Thing','chillhop','HoliznaCC0',null,null,310,true,'cc0','https://creativecommons.org/publicdomain/zero/1.0/','https://freemusicarchive.org/music/holiznacc0/ocean-memory-lo-fi-chill/i-dont-understand-a-thing/','Listed in the artist''s FMA CC0 public-domain credits; playback resolver verifies the individual track page declares CC0 1.0 Universal.',now()),
  ('music','Roof Tops','chillhop','HoliznaCC0',null,null,320,true,'cc0','https://creativecommons.org/publicdomain/zero/1.0/','https://freemusicarchive.org/music/holiznacc0/summer-air-lo-fi/roof-tops/','Listed in the artist''s FMA CC0 public-domain credits; playback resolver verifies the individual track page declares CC0 1.0 Universal.',now()),
  ('music','Summer Felt Longer Then','chillhop','HoliznaCC0',null,null,330,true,'cc0','https://creativecommons.org/publicdomain/zero/1.0/','https://freemusicarchive.org/music/holiznacc0/summer-air-lo-fi/summer-felt-longer-then/','Listed in the artist''s FMA CC0 public-domain credits; playback resolver verifies the individual track page declares CC0 1.0 Universal.',now()),
  ('music','The Last Long Day','chillhop','HoliznaCC0',null,null,340,true,'cc0','https://creativecommons.org/publicdomain/zero/1.0/','https://freemusicarchive.org/music/holiznacc0/summer-air-lo-fi/the-last-long-day/','Listed in the artist''s FMA CC0 public-domain credits; playback resolver verifies the individual track page declares CC0 1.0 Universal.',now()),
  ('music','August Never Lasts','chillhop','HoliznaCC0',null,null,350,true,'cc0','https://creativecommons.org/publicdomain/zero/1.0/','https://freemusicarchive.org/music/holiznacc0/summer-air-lo-fi/august-never-lasts/','Listed in the artist''s FMA CC0 public-domain credits; playback resolver verifies the individual track page declares CC0 1.0 Universal.',now()),
  ('music','Faded in the Sunlight','chillhop','HoliznaCC0',null,null,360,true,'cc0','https://creativecommons.org/publicdomain/zero/1.0/','https://freemusicarchive.org/music/holiznacc0/summer-air-lo-fi/faded-in-the-sunlight/','Listed in the artist''s FMA CC0 public-domain credits; playback resolver verifies the individual track page declares CC0 1.0 Universal.',now()),
  ('music','When Time Called Me Darling','chillhop','HoliznaCC0',null,null,370,true,'cc0','https://creativecommons.org/publicdomain/zero/1.0/','https://freemusicarchive.org/music/holiznacc0/public-domain-lofi/when-time-called-me-darling-lofi-relaxing-chill/','Listed in the artist''s FMA CC0 public-domain credits; playback resolver verifies the individual track page declares CC0 1.0 Universal.',now()),
  ('music','Still Life','chillhop','HoliznaCC0',null,null,380,true,'cc0','https://creativecommons.org/publicdomain/zero/1.0/','https://freemusicarchive.org/music/holiznacc0/public-domain-lofi/still-life-lofi-chill-nostalgic/','Listed in the artist''s FMA CC0 public-domain credits; playback resolver verifies the individual track page declares CC0 1.0 Universal.',now()),
  ('music','Tranquil Mindscape','chillhop','HoliznaCC0',null,null,390,true,'cc0','https://creativecommons.org/publicdomain/zero/1.0/','https://freemusicarchive.org/music/holiznacc0/public-domain-lofi/tranquil-mindscape-lofi-happy-reflection/','Listed in the artist''s FMA CC0 public-domain credits; playback resolver verifies the individual track page declares CC0 1.0 Universal.',now()),
  ('music','Birds','chillhop','HoliznaCC0',null,null,400,true,'cc0','https://creativecommons.org/publicdomain/zero/1.0/','https://freemusicarchive.org/music/holiznacc0/public-domain-lofi/birds-lofi-chill/','Listed in the artist''s FMA CC0 public-domain credits; playback resolver verifies the individual track page declares CC0 1.0 Universal.',now()),
  ('music','Waiting Around','chillhop','HoliznaCC0',null,null,410,true,'cc0','https://creativecommons.org/publicdomain/zero/1.0/','https://freemusicarchive.org/music/holiznacc0/public-domain-lofi/waiting-around-lofi-calm/','Listed in the artist''s FMA CC0 public-domain credits; playback resolver verifies the individual track page declares CC0 1.0 Universal.',now()),
  ('music','Shimmer','chillhop','HoliznaCC0',null,null,420,true,'cc0','https://creativecommons.org/publicdomain/zero/1.0/','https://freemusicarchive.org/music/holiznacc0/public-domain-lofi/shimmer-lofi-chill/','Listed in the artist''s FMA CC0 public-domain credits; playback resolver verifies the individual track page declares CC0 1.0 Universal.',now()),
  ('music','Warm Fuzz','chillhop','HoliznaCC0',null,null,430,true,'cc0','https://creativecommons.org/publicdomain/zero/1.0/','https://freemusicarchive.org/music/holiznacc0/public-domain-lofi/warm-fuzz-lofi-retro/','Listed in the artist''s FMA CC0 public-domain credits; playback resolver verifies the individual track page declares CC0 1.0 Universal.',now()),
  ('music','Ode To Forgetting','chillhop','HoliznaCC0',null,null,440,true,'cc0','https://creativecommons.org/publicdomain/zero/1.0/','https://freemusicarchive.org/music/holiznacc0/public-domain-lofi/ode-to-forgetting-lofi-chill-relax/','Listed in the artist''s FMA CC0 public-domain credits; playback resolver verifies the individual track page declares CC0 1.0 Universal.',now()),
  ('music','Wave Maker','chillhop','HoliznaCC0',null,null,450,true,'cc0','https://creativecommons.org/publicdomain/zero/1.0/','https://freemusicarchive.org/music/holiznacc0/public-domain-lofi/wave-maker-lofi-dreamy-retro/','Listed in the artist''s FMA CC0 public-domain credits; playback resolver verifies the individual track page declares CC0 1.0 Universal.',now()),
  ('music','Ease into Night','chillhop','HoliznaCC0',null,null,460,true,'cc0','https://creativecommons.org/publicdomain/zero/1.0/','https://freemusicarchive.org/music/holiznacc0/public-domain-lofi/ease-into-night-lofi-relax-chill/','Listed in the artist''s FMA CC0 public-domain credits; playback resolver verifies the individual track page declares CC0 1.0 Universal.',now()),
  ('music','Dreamy Reverie','chillhop','HoliznaCC0',null,null,470,true,'cc0','https://creativecommons.org/publicdomain/zero/1.0/','https://freemusicarchive.org/music/holiznacc0/public-domain-lofi/dreamy-reverie-lofi-nostalgic-chill/','Listed in the artist''s FMA CC0 public-domain credits; playback resolver verifies the individual track page declares CC0 1.0 Universal.',now()),
  ('music','Infinite Echoes','chillhop','HoliznaCC0',null,null,480,true,'cc0','https://creativecommons.org/publicdomain/zero/1.0/','https://freemusicarchive.org/music/holiznacc0/public-domain-lofi/infinite-echoes-lofi-dreamy-soft/','Listed in the artist''s FMA CC0 public-domain credits; playback resolver verifies the individual track page declares CC0 1.0 Universal.',now()),
  ('music','Wetlands','chillhop','HoliznaCC0',null,null,490,true,'cc0','https://creativecommons.org/publicdomain/zero/1.0/','https://freemusicarchive.org/music/holiznacc0/public-domain-lofi/wetlands-lofi-calm-relaxed/','Listed in the artist''s FMA CC0 public-domain credits; playback resolver verifies the individual track page declares CC0 1.0 Universal.',now()),
  ('music','Color Of A Soul','chillhop','HoliznaCC0',null,null,500,true,'cc0','https://creativecommons.org/publicdomain/zero/1.0/','https://freemusicarchive.org/music/holiznacc0/public-domain-lofi/color-of-a-soul-lofi-calm-nostalgic/','Listed in the artist''s FMA CC0 public-domain credits; playback resolver verifies the individual track page declares CC0 1.0 Universal.',now()),
  ('music','Kodama','chillhop','HoliznaCC0',null,null,510,true,'cc0','https://creativecommons.org/publicdomain/zero/1.0/','https://freemusicarchive.org/music/holiznacc0/nature-spirit/kodama/','Listed in the artist''s FMA CC0 public-domain credits; playback resolver verifies the individual track page declares CC0 1.0 Universal.',now()),
  ('music','Kitsune','chillhop','HoliznaCC0',null,null,520,true,'cc0','https://creativecommons.org/publicdomain/zero/1.0/','https://freemusicarchive.org/music/holiznacc0/nature-spirit/kitsune/','Listed in the artist''s FMA CC0 public-domain credits; playback resolver verifies the individual track page declares CC0 1.0 Universal.',now()),
  ('music','Tengu','chillhop','HoliznaCC0',null,null,530,true,'cc0','https://creativecommons.org/publicdomain/zero/1.0/','https://freemusicarchive.org/music/holiznacc0/nature-spirit/tengu/','Listed in the artist''s FMA CC0 public-domain credits; playback resolver verifies the individual track page declares CC0 1.0 Universal.',now()),
  ('music','Tanuki','chillhop','HoliznaCC0',null,null,540,true,'cc0','https://creativecommons.org/publicdomain/zero/1.0/','https://freemusicarchive.org/music/holiznacc0/nature-spirit/tanuki/','Listed in the artist''s FMA CC0 public-domain credits; playback resolver verifies the individual track page declares CC0 1.0 Universal.',now()),
  ('music','Tsukumogami','chillhop','HoliznaCC0',null,null,550,true,'cc0','https://creativecommons.org/publicdomain/zero/1.0/','https://freemusicarchive.org/music/holiznacc0/nature-spirit/tsukumogami/','Listed in the artist''s FMA CC0 public-domain credits; playback resolver verifies the individual track page declares CC0 1.0 Universal.',now()),
  ('music','Yuki-onna','chillhop','HoliznaCC0',null,null,560,true,'cc0','https://creativecommons.org/publicdomain/zero/1.0/','https://freemusicarchive.org/music/holiznacc0/nature-spirit/yuki-onna/','Listed in the artist''s FMA CC0 public-domain credits; playback resolver verifies the individual track page declares CC0 1.0 Universal.',now()),
  ('music','Feeling Human Again','chillhop','HoliznaCC0',null,null,570,true,'cc0','https://creativecommons.org/publicdomain/zero/1.0/','https://freemusicarchive.org/music/holiznacc0/spring-woke-me-up/feeling-human-again/','Listed in the artist''s FMA CC0 public-domain credits; playback resolver verifies the individual track page declares CC0 1.0 Universal.',now()),
  ('music','Toy Box','chillhop','HoliznaCC0',null,null,580,true,'cc0','https://creativecommons.org/publicdomain/zero/1.0/','https://freemusicarchive.org/music/holiznacc0/spring-woke-me-up/toy-box/','Listed in the artist''s FMA CC0 public-domain credits; playback resolver verifies the individual track page declares CC0 1.0 Universal.',now()),
  ('music','Foley Of Man','chillhop','HoliznaCC0',null,null,590,true,'cc0','https://creativecommons.org/publicdomain/zero/1.0/','https://freemusicarchive.org/music/holiznacc0/spring-woke-me-up/foley-of-man/','Listed in the artist''s FMA CC0 public-domain credits; playback resolver verifies the individual track page declares CC0 1.0 Universal.',now()),
  ('music','Hope On Repeat','chillhop','HoliznaCC0',null,null,600,true,'cc0','https://creativecommons.org/publicdomain/zero/1.0/','https://freemusicarchive.org/music/holiznacc0/spring-woke-me-up/hope-on-repeat/','Listed in the artist''s FMA CC0 public-domain credits; playback resolver verifies the individual track page declares CC0 1.0 Universal.',now()),
  ('music','Spring In Sight','chillhop','HoliznaCC0',null,null,610,true,'cc0','https://creativecommons.org/publicdomain/zero/1.0/','https://freemusicarchive.org/music/holiznacc0/spring-woke-me-up/spring-in-sight/','Listed in the artist''s FMA CC0 public-domain credits; playback resolver verifies the individual track page declares CC0 1.0 Universal.',now()),
  ('music','Seasonal Depression','chillhop','HoliznaCC0',null,null,620,true,'cc0','https://creativecommons.org/publicdomain/zero/1.0/','https://freemusicarchive.org/music/holiznacc0/spring-woke-me-up/seasonal-depression/','Listed in the artist''s FMA CC0 public-domain credits; playback resolver verifies the individual track page declares CC0 1.0 Universal.',now()),
  ('music','2 Hour Delay','chillhop','HoliznaCC0',null,null,630,true,'cc0','https://creativecommons.org/publicdomain/zero/1.0/','https://freemusicarchive.org/music/holiznacc0/winter-lofi/2-hour-delay-1/','Listed in the artist''s FMA CC0 public-domain credits; playback resolver verifies the individual track page declares CC0 1.0 Universal.',now()),
  ('music','Winter Blues','chillhop','HoliznaCC0',null,null,640,true,'cc0','https://creativecommons.org/publicdomain/zero/1.0/','https://freemusicarchive.org/music/holiznacc0/winter-lofi/winter-blues/','Listed in the artist''s FMA CC0 public-domain credits; playback resolver verifies the individual track page declares CC0 1.0 Universal.',now()),
  ('music','First Snow','chillhop','HoliznaCC0',null,null,650,true,'cc0','https://creativecommons.org/publicdomain/zero/1.0/','https://freemusicarchive.org/music/holiznacc0/winter-lofi/first-snowmp3/','Listed in the artist''s FMA CC0 public-domain credits; playback resolver verifies the individual track page declares CC0 1.0 Universal.',now()),
  ('music','Snow Drift','chillhop','HoliznaCC0',null,null,660,true,'cc0','https://creativecommons.org/publicdomain/zero/1.0/','https://freemusicarchive.org/music/holiznacc0/winter-lofi/snow-drift/','Listed in the artist''s FMA CC0 public-domain credits; playback resolver verifies the individual track page declares CC0 1.0 Universal.',now()),
  ('music','Fire Place','chillhop','HoliznaCC0',null,null,670,true,'cc0','https://creativecommons.org/publicdomain/zero/1.0/','https://freemusicarchive.org/music/holiznacc0/winter-lofi/fire-place/','Listed in the artist''s FMA CC0 public-domain credits; playback resolver verifies the individual track page declares CC0 1.0 Universal.',now()),
  ('music','Windows Down','chillhop','HoliznaCC0',null,null,680,true,'cc0','https://creativecommons.org/publicdomain/zero/1.0/','https://freemusicarchive.org/music/holiznacc0/lazy-summer-lofi-1/windows-downmp3/','Listed in the artist''s FMA CC0 public-domain credits; playback resolver verifies the individual track page declares CC0 1.0 Universal.',now()),
  ('music','Blue Skies','chillhop','HoliznaCC0',null,null,690,true,'cc0','https://creativecommons.org/publicdomain/zero/1.0/','https://freemusicarchive.org/music/holiznacc0/lazy-summer-lofi-1/blue-skiesmp3/','Listed in the artist''s FMA CC0 public-domain credits; playback resolver verifies the individual track page declares CC0 1.0 Universal.',now()),
  ('music','Laundry On The Wire','chillhop','HoliznaCC0',null,null,700,true,'cc0','https://creativecommons.org/publicdomain/zero/1.0/','https://freemusicarchive.org/music/holiznacc0/lazy-summer-lofi-1/laundry-on-the-wiremp3/','Listed in the artist''s FMA CC0 public-domain credits; playback resolver verifies the individual track page declares CC0 1.0 Universal.',now()),
  ('music','Waves','chillhop','HoliznaCC0',null,null,710,true,'cc0','https://creativecommons.org/publicdomain/zero/1.0/','https://freemusicarchive.org/music/holiznacc0/lazy-summer-lofi-1/wavesmp3/','Listed in the artist''s FMA CC0 public-domain credits; playback resolver verifies the individual track page declares CC0 1.0 Universal.',now())
on conflict (source_url) where source_url is not null do nothing;

-- END web/supabase/migrations/202701010006_expand_background_radio_to_50_tracks.sql