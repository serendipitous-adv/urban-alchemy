-- Independent, reusable Quest pages. This schema deliberately does not depend on
-- the retired composition/semantic engine or its publication RPC.
create table if not exists public.ua_quest_pages (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 2 and 120),
  description text not null check (char_length(trim(description)) between 10 and 3000),
  status text not null default 'draft' check (status in ('draft','published','archived')),
  module_config jsonb not null default '{}'::jsonb check (jsonb_typeof(module_config) = 'object'),
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz
);

create index if not exists ua_quest_pages_public_idx
  on public.ua_quest_pages (updated_at desc) where status = 'published';
create index if not exists ua_quest_pages_creator_idx
  on public.ua_quest_pages (creator_id, updated_at desc);

alter table public.ua_quest_pages enable row level security;
drop policy if exists "Public can read published Quest pages" on public.ua_quest_pages;
create policy "Public can read published Quest pages"
  on public.ua_quest_pages for select to anon, authenticated
  using (status = 'published' or creator_id = auth.uid());
drop policy if exists "Players can create their own Quest pages" on public.ua_quest_pages;
create policy "Players can create their own Quest pages"
  on public.ua_quest_pages for insert to authenticated
  with check (creator_id = auth.uid());
drop policy if exists "Creators can update their own Quest pages" on public.ua_quest_pages;
create policy "Creators can update their own Quest pages"
  on public.ua_quest_pages for update to authenticated
  using (creator_id = auth.uid())
  with check (creator_id = auth.uid());
grant select, insert, update on public.ua_quest_pages to authenticated;
grant select on public.ua_quest_pages to anon;

create or replace function public.ua_touch_quest_page()
returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  if tg_op = 'UPDATE' then
    new.version := old.version + 1;
  end if;
  if new.status = 'published' and new.published_at is null then
    new.published_at := now();
  end if;
  return new;
end;
$$;
drop trigger if exists ua_quest_pages_touch on public.ua_quest_pages;
create trigger ua_quest_pages_touch before insert or update on public.ua_quest_pages
for each row execute function public.ua_touch_quest_page();

create table if not exists public.ua_quest_sidequest_suggestions (
  id uuid primary key default gen_random_uuid(),
  quest_id uuid not null references public.ua_quest_pages(id) on delete cascade,
  submitted_by uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(trim(body)) between 5 and 1200),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint ua_quest_sidequest_unique unique (quest_id, submitted_by, body)
);
create index if not exists ua_quest_sidequest_page_status_idx
  on public.ua_quest_sidequest_suggestions (quest_id, status, created_at desc);

alter table public.ua_quest_sidequest_suggestions enable row level security;
drop policy if exists "Players can read visible Quest side quests" on public.ua_quest_sidequest_suggestions;
create policy "Players can read visible Quest side quests"
  on public.ua_quest_sidequest_suggestions for select to authenticated
  using (
    status = 'approved'
    or submitted_by = auth.uid()
    or exists (select 1 from public.ua_quest_pages q where q.id = quest_id and q.creator_id = auth.uid())
  );
drop policy if exists "Players can suggest Quest side quests" on public.ua_quest_sidequest_suggestions;
create policy "Players can suggest Quest side quests"
  on public.ua_quest_sidequest_suggestions for insert to authenticated
  with check (
    submitted_by = auth.uid()
    and exists (select 1 from public.ua_quest_pages q where q.id = quest_id and q.status = 'published' and coalesce((q.module_config #>> '{contributions,settings,allowSuggestions}')::boolean, true))
  );
grant select, insert on public.ua_quest_sidequest_suggestions to authenticated;

create or replace function public.ua_review_quest_sidequest(
  p_suggestion_id uuid,
  p_decision text
) returns void
language plpgsql security definer set search_path = public, auth as $function$
declare
  v_creator uuid;
begin
  if p_decision not in ('approved','rejected') then
    raise exception 'Choose approve or reject.';
  end if;
  select q.creator_id into v_creator
  from public.ua_quest_sidequest_suggestions s
  join public.ua_quest_pages q on q.id = s.quest_id
  where s.id = p_suggestion_id and s.status = 'pending';
  if v_creator is null or v_creator <> auth.uid() then
    raise exception 'Only the Quest creator can review this suggestion.';
  end if;
  update public.ua_quest_sidequest_suggestions
  set status = p_decision, reviewed_by = auth.uid(), reviewed_at = now()
  where id = p_suggestion_id and status = 'pending';
end;
$function$;
revoke all on function public.ua_review_quest_sidequest(uuid,text) from public, anon;
grant execute on function public.ua_review_quest_sidequest(uuid,text) to authenticated;
