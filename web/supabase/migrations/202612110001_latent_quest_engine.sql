-- Latent Quest Engine: expandable primitive vocabulary, reusable compositions,
-- published quest records, and community proposals.
-- Apply after the existing shared platform migrations.

create table if not exists public.quest_primitives (
  id text primary key,
  name text not null,
  kind text not null check (kind in ('action','objective','condition','constraint','location','schedule','participation','verification','reward','outcome')),
  category text not null,
  description text not null default '',
  aliases text[] not null default '{}',
  parameters jsonb not null default '[]'::jsonb check (jsonb_typeof(parameters) = 'array'),
  compatible_with text[] not null default '{}',
  status text not null default 'active' check (status in ('active','proposed','retired')),
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists quest_primitives_kind_category_idx on public.quest_primitives(kind, category);
create index if not exists quest_primitives_aliases_idx on public.quest_primitives using gin(aliases);
create trigger quest_primitives_set_updated_at before update on public.quest_primitives
for each row execute function public.ua_set_updated_at();
alter table public.quest_primitives enable row level security;
grant select on public.quest_primitives to anon, authenticated;
create policy "Active quest primitives are public" on public.quest_primitives
for select to anon, authenticated using (status = 'active');

create table if not exists public.quest_patterns (
  id text primary key,
  title text not null,
  description text not null default '',
  primitive_ids text[] not null default '{}',
  tags text[] not null default '{}',
  estimated_minutes integer not null default 60 check (estimated_minutes > 0),
  participation text not null default 'either' check (participation in ('solo','group','either')),
  impact text not null default '',
  status text not null default 'published' check (status in ('published','retired')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists quest_patterns_tags_idx on public.quest_patterns using gin(tags);
alter table public.quest_patterns enable row level security;
grant select on public.quest_patterns to anon, authenticated;
create policy "Published quest patterns are public" on public.quest_patterns
for select to anon, authenticated using (status = 'published');

create table if not exists public.quest_primitive_proposals (
  id uuid primary key default gen_random_uuid(),
  proposer_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (length(trim(name)) between 2 and 80),
  suggested_id text,
  kind text not null check (kind in ('action','objective','condition','constraint','location','schedule','participation','verification','reward','outcome')),
  category text not null,
  description text not null check (length(trim(description)) between 10 and 1000),
  aliases text[] not null default '{}',
  parameters jsonb not null default '[]'::jsonb check (jsonb_typeof(parameters) = 'array'),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now()
);
create index if not exists quest_primitive_proposals_owner_idx on public.quest_primitive_proposals(proposer_id, created_at desc);
alter table public.quest_primitive_proposals enable row level security;
grant select, insert on public.quest_primitive_proposals to authenticated;
create policy "Players submit primitive proposals" on public.quest_primitive_proposals
for insert to authenticated with check (auth.uid() = proposer_id);
create policy "Players read their own primitive proposals" on public.quest_primitive_proposals
for select to authenticated using (auth.uid() = proposer_id);

create table if not exists public.quests (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (length(trim(title)) between 2 and 120),
  description text not null default '',
  quest_type text not null default 'side_quest' check (quest_type in ('side_quest','quest')),
  participant_count smallint not null default 1 check (participant_count in (1,3)),
  status text not null default 'draft' check (status in ('draft','published','archived')),
  tags text[] not null default '{}',
  discovery_metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(discovery_metadata) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.quests add column if not exists quest_type text not null default 'side_quest';
alter table public.quests add column if not exists participant_count smallint not null default 1;
do $ begin
  if not exists (select 1 from pg_constraint where conname = 'quests_type_participant_count_check' and conrelid = 'public.quests'::regclass) then
    alter table public.quests add constraint quests_type_participant_count_check
      check ((quest_type = 'side_quest' and participant_count = 1) or (quest_type = 'quest' and participant_count = 3));
  end if;
end $;
create index if not exists quests_public_discovery_idx on public.quests(status, created_at desc);
create index if not exists quests_tags_idx on public.quests using gin(tags);
create trigger quests_set_updated_at before update on public.quests
for each row execute function public.ua_set_updated_at();
alter table public.quests enable row level security;
grant select on public.quests to anon, authenticated;
grant insert, update, delete on public.quests to authenticated;
create policy "Published quests are public" on public.quests
for select to anon, authenticated using (status = 'published');
create policy "Creators manage their own quests" on public.quests
for all to authenticated using (auth.uid() = creator_id) with check (auth.uid() = creator_id);

create table if not exists public.quest_versions (
  id uuid primary key default gen_random_uuid(),
  quest_id uuid not null references public.quests(id) on delete cascade,
  version integer not null check (version > 0),
  definition jsonb not null check (jsonb_typeof(definition) = 'object'),
  created_by uuid not null references auth.users(id),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  unique (quest_id, version)
);
create index if not exists quest_versions_quest_idx on public.quest_versions(quest_id, version desc);
alter table public.quest_versions enable row level security;
grant select, insert on public.quest_versions to authenticated;
create policy "Creators read their quest versions" on public.quest_versions
for select to authenticated using (exists (select 1 from public.quests q where q.id = quest_id and q.creator_id = auth.uid()));
create policy "Published quest versions are public" on public.quest_versions
for select to anon, authenticated using (published_at is not null and exists (select 1 from public.quests q where q.id = quest_id and q.status = 'published'));
create policy "Creators add versions to their quests" on public.quest_versions
for insert to authenticated with check (created_by = auth.uid() and exists (select 1 from public.quests q where q.id = quest_id and q.creator_id = auth.uid()));

-- Stable, human-curated seed vocabulary. Re-running this migration is safe.
insert into public.quest_primitives (id,name,kind,category,description,aliases,parameters,compatible_with)
values
('action.walk','Walk','action','Movement','Travel on foot along a route or to a destination.',array['hike','stroll','trek','walk to'],'[{"id":"distance","label":"Distance","type":"number"},{"id":"destination","label":"Destination","type":"text"}]'::jsonb,array['objective','location','schedule','verification','constraint']),
('action.cycle','Cycle','action','Movement','Travel by bicycle.',array['bike','bicycle','ride'],'[{"id":"distance","label":"Distance","type":"number"},{"id":"destination","label":"Destination","type":"text"}]'::jsonb,array['objective','location','schedule','verification','constraint']),
('action.visit','Visit','action','Explore','Go to a place, person, or point of interest.',array['go to','stop at','drop by','explore'],'[{"id":"destination","label":"Destination","type":"text","required":true}]'::jsonb,array['objective','location','schedule','verification']),
('action.observe','Observe','action','Explore','Notice, inspect, or document something in the world.',array['notice','look for','inspect','watch'],'[{"id":"subject","label":"What to observe","type":"text"}]'::jsonb,array['objective','location','verification']),
('action.photograph','Photograph','action','Create','Capture a photograph of a subject or place.',array['take a photo','take pictures','snap a picture'],'[{"id":"subject","label":"Subject","type":"text"}]'::jsonb,array['objective','location','verification','outcome']),
('action.create','Create','action','Create','Make an original object, artwork, resource, or experience.',array['make','craft','produce','design'],'[{"id":"artifact","label":"What to create","type":"text","required":true}]'::jsonb,array['objective','schedule','verification','outcome','reward']),
('action.write','Write','action','Create','Produce a written contribution or record.',array['document','compose','author','write up'],'[{"id":"subject","label":"Subject","type":"text"}]'::jsonb,array['objective','verification','outcome']),
('action.research','Research','action','Learn','Investigate a question, topic, or local need.',array['investigate','look into','study'],'[{"id":"question","label":"Research question","type":"text"}]'::jsonb,array['objective','verification','outcome']),
('action.help','Help','action','Contribute','Offer practical assistance to a person or group.',array['assist','support','lend a hand','volunteer'],'[{"id":"need","label":"What help is needed","type":"text"}]'::jsonb,array['objective','location','schedule','participation','verification','outcome']),
('action.gather','Gather','action','Connect','Bring people, materials, or resources together.',array['assemble','meet up','convene','collect'],'[{"id":"purpose","label":"Purpose","type":"text"}]'::jsonb,array['objective','location','schedule','participation','constraint','verification']),
('action.organize','Organize','action','Connect','Coordinate an event, activity, or collective effort.',array['host','arrange','put on','coordinate'],'[{"id":"event","label":"What to organize","type":"text","required":true}]'::jsonb,array['objective','location','schedule','participation','constraint','verification','reward']),
('action.attend','Attend','action','Connect','Take part in an event or shared activity.',array['participate','join','show up'],'[{"id":"event","label":"Event","type":"text"}]'::jsonb,array['objective','location','schedule','participation','verification']),
('action.teach','Teach','action','Learn','Share a skill or knowledge with another person.',array['instruct','demonstrate','show someone how'],'[{"id":"skill","label":"Skill or knowledge","type":"text","required":true}]'::jsonb,array['objective','location','schedule','participation','verification','outcome']),
('action.build','Build or repair','action','Make','Construct, maintain, or repair something useful.',array['repair','fix','construct','restore'],'[{"id":"thing","label":"What to build or repair","type":"text","required":true}]'::jsonb,array['objective','location','schedule','participation','verification','outcome']),
('action.clean','Clean','action','Contribute','Clean or restore a shared space or object.',array['tidy','remove litter','pick up trash','clear'],'[{"id":"place","label":"What to clean","type":"text"}]'::jsonb,array['objective','location','schedule','participation','verification','outcome']),
('action.plant','Plant','action','Nature','Plant, tend, or propagate living things.',array['garden','grow','seed','cultivate'],'[{"id":"species","label":"What to plant","type":"text"}]'::jsonb,array['objective','location','schedule','verification','outcome']),
('action.share','Share','action','Contribute','Share an item, resource, story, or useful knowledge.',array['give','offer','contribute','exchange'],'[{"id":"resource","label":"What to share","type":"text"}]'::jsonb,array['objective','location','participation','verification','outcome']),
('objective.complete','Complete an objective','objective','Structure','Define the result that must be achieved.',array['accomplish','finish','complete'],'[{"id":"result","label":"Desired result","type":"text","required":true}]'::jsonb,array['action','condition','constraint','verification','reward']),
('condition.minimum_people','Minimum participants','condition','Participation','Require a minimum number of participants.',array['at least','minimum people','group size'],'[{"id":"count","label":"Number of people","type":"number","required":true}]'::jsonb,array['participation','action']),
('constraint.free','Free to participate','constraint','Access','Participation must not require payment.',array['free','no cost','no charge'],'[]'::jsonb,array['participation','action','objective']),
('location.public','Public location','location','Place','The activity takes place in a publicly accessible location.',array['public park','public space','town square'],'[{"id":"place","label":"Place","type":"text"}]'::jsonb,array['action','schedule','participation']),
('location.online','Online','location','Place','The activity takes place online.',array['remote','virtual','on the internet'],'[{"id":"platform","label":"Platform (optional)","type":"text"}]'::jsonb,array['action','schedule','participation']),
('schedule.deadline','Deadline','schedule','Time','Set the latest time by which the objective should be completed.',array['by','before','deadline','due'],'[{"id":"date","label":"Due date","type":"text","required":true}]'::jsonb,array['action','objective','participation']),
('schedule.duration','Duration','schedule','Time','Set an expected time commitment.',array['minutes','hours','for'],'[{"id":"minutes","label":"Minutes","type":"number"}]'::jsonb,array['action','objective','participation']),
('participation.open','Open participation','participation','Access','Anyone who meets the stated requirements can participate.',array['anyone','open to all','public'],'[]'::jsonb,array['action','constraint','condition']),
('participation.invite','Invitation only','participation','Access','Participation is limited to invited people.',array['invite only','private group'],'[]'::jsonb,array['action','constraint','condition']),
('verification.attestation','Self-attestation','verification','Completion','The participant confirms that they completed the quest.',array['confirm','attest','self report'],'[]'::jsonb,array['action','objective','outcome']),
('verification.photo','Photo evidence','verification','Completion','A photograph can be submitted as optional or required evidence.',array['photo proof','photographic evidence','picture'],'[]'::jsonb,array['action','objective','outcome']),
('verification.peer','Peer confirmation','verification','Completion','Another participant confirms completion.',array['witness','peer review','another person confirms'],'[]'::jsonb,array['action','objective','participation']),
('reward.scaf','SCAF reward','reward','Rewards','Attach a configured SCAF reward to completion.',array['reward','scaf','points'],'[{"id":"amount","label":"Amount","type":"number"}]'::jsonb,array['objective','outcome']),
('outcome.community','Community benefit','outcome','Impact','Describe a benefit produced for a community.',array['community impact','public benefit','collective good'],'[{"id":"benefit","label":"Expected benefit","type":"text"}]'::jsonb,array['action','objective','verification'])
on conflict (id) do update set name=excluded.name, kind=excluded.kind, category=excluded.category,
description=excluded.description, aliases=excluded.aliases, parameters=excluded.parameters,
compatible_with=excluded.compatible_with, status='active', version=public.quest_primitives.version+1;

insert into public.quest_patterns (id,title,description,primitive_ids,tags,estimated_minutes,participation,impact)
values
('pattern.community-gathering','Bring people together','Create a shared gathering around a purpose, place, and time.',array['action.organize','location.public','schedule.deadline','participation.open','verification.attestation'],array['community','social','event'],120,'group','Connection and shared experience'),
('pattern.neighborhood-cleanup','Care for a shared place','Coordinate a small effort to clean or restore a public space.',array['action.clean','location.public','participation.open','condition.minimum_people','verification.photo','outcome.community'],array['community','nature','volunteer','environment'],90,'group','A cleaner shared environment'),
('pattern.skill-exchange','Exchange a useful skill','Teach something you know and learn something from another person.',array['action.teach','action.attend','location.public','participation.open','verification.peer'],array['learning','community','skills','social'],60,'group','Knowledge shared between people'),
('pattern.local-exploration','Discover somewhere nearby','Explore a place and document something worth noticing.',array['action.visit','action.observe','action.photograph','location.public','verification.photo'],array['explore','nature','art','solo'],45,'either','A new perspective on a familiar place'),
('pattern.community-garden','Grow something together','Plant or tend something that can benefit others.',array['action.plant','location.public','participation.open','schedule.duration','verification.photo','outcome.community'],array['nature','community','food','environment'],75,'group','Living things and shared resources'),
('pattern.repair-help','Make something useful again','Offer a repair or practical helping hand.',array['action.build','action.help','participation.open','verification.attestation','outcome.community'],array['skills','repair','volunteer','community'],90,'either','Useful things kept in service'),
('pattern.creative-contribution','Leave a creative contribution','Make and share something that adds to a common place or conversation.',array['action.create','action.share','participation.open','verification.photo','outcome.community'],array['art','create','community','expression'],60,'either','A new shared cultural artifact'),
('pattern.knowledge-trail','Follow a question','Research a local question and publish what you discover.',array['action.research','action.write','action.share','verification.attestation'],array['learning','research','explore','solo'],120,'solo','Useful knowledge made available')
on conflict (id) do update set title=excluded.title, description=excluded.description,
primitive_ids=excluded.primitive_ids, tags=excluded.tags, estimated_minutes=excluded.estimated_minutes,
participation=excluded.participation, impact=excluded.impact, status='published';
