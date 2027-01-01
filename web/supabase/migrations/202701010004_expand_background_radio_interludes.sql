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
