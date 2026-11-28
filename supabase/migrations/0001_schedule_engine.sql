-- 0001_schedule_engine.sql
-- Schedule engine core: accounts (profiles), action types, decks, blocks,
-- alarm rules, immutable deck versions (for sharing / copying / buying later),
-- and block completions (progress + verification level).
--
-- Conventions
--   * Every user-owned row carries the owner (directly or through its deck).
--   * Row Level Security is ON for every table. Default is "owner only".
--   * Weekdays: 0 = Monday ... 6 = Sunday.
--   * Time of day is stored as minutes from local midnight (0..1439), so a
--     schedule means the same wall-clock time in whatever timezone the user is in.
--     A block may cross midnight: start 1380 (23:00) + duration 480 = ends 07:00.

------------------------------------------------------------------------------
-- helpers
------------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

------------------------------------------------------------------------------
-- profiles (one per auth user)
------------------------------------------------------------------------------
create table public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  username      text not null,
  display_name  text not null default '',
  avatar_url    text,
  timezone      text not null default 'UTC',
  locale        text not null default 'mn',
  discoverable  boolean not null default false,   -- may be found by username (friends, phase 3)
  active_deck_id uuid,                            -- FK added after decks exists
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint profiles_username_format check (username ~ '^[a-z0-9_]{3,24}$'),
  constraint profiles_display_name_len check (char_length(display_name) <= 60)
);
create unique index profiles_username_key on public.profiles (username);
create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- Create the profile automatically when someone signs up (Google or email).
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, username)
  values (new.id, 'user_' || substr(replace(new.id::text, '-', ''), 1, 10));
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

------------------------------------------------------------------------------
-- action types: prebuilt (owner_id is null) or the user's own
-- Alarm rules attach to the TYPE, so renaming a block never breaks them.
------------------------------------------------------------------------------
create table public.action_types (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid references public.profiles (id) on delete cascade,  -- null = prebuilt
  key        text not null,        -- stable id used by templates: 'workout', 'study', 'sleep'
  name       text not null,        -- default display name
  icon       text not null default 'circle',
  color      text not null default '#0b7a75',
  created_at timestamptz not null default now(),
  constraint action_types_key_format check (key ~ '^[a-z][a-z0-9_]{1,31}$'),
  constraint action_types_name_len check (char_length(name) between 1 and 40),
  constraint action_types_color_format check (color ~ '^#[0-9a-fA-F]{6}$')
);
create unique index action_types_system_key on public.action_types (key) where owner_id is null;
create unique index action_types_owner_key  on public.action_types (owner_id, key) where owner_id is not null;

insert into public.action_types (key, name, icon, color) values
  ('workout',    'Workout',    'dumbbell',  '#b45f06'),
  ('study',      'Study',      'book-open', '#2563a8'),
  ('sleep',      'Sleep',      'moon',      '#5b4fb5'),
  ('meal',       'Meal',       'utensils',  '#5f7d1c'),
  ('work',       'Work',       'briefcase', '#14232d'),
  ('break',      'Break',      'coffee',    '#8a98a3'),
  ('meditation', 'Meditation', 'flower',    '#0b7a75'),
  ('commute',    'Commute',    'route',     '#586b78'),
  ('social',     'Social',     'users',     '#be3455'),
  ('chores',     'Chores',     'home',      '#8a5a2b');

------------------------------------------------------------------------------
-- decks: a named set of weekly blocks ("Study deck", "Workout deck")
------------------------------------------------------------------------------
create table public.decks (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references public.profiles (id) on delete cascade,
  name        text not null,
  description text not null default '',
  focus       text,                                   -- optional hint: an action type key
  visibility  text not null default 'private',        -- 'friends' behaves as private until friendships exist
  forked_from_version_id uuid,                        -- provenance when copied from a shared / bought deck
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint decks_name_len check (char_length(name) between 1 and 80),
  constraint decks_visibility check (visibility in ('private', 'friends', 'public'))
);
create index decks_owner_idx on public.decks (owner_id);
create trigger decks_updated_at before update on public.decks
  for each row execute function public.set_updated_at();

alter table public.profiles
  add constraint profiles_active_deck_fk
  foreign key (active_deck_id) references public.decks (id) on delete set null;

------------------------------------------------------------------------------
-- blocks: one recurring slot in a deck
------------------------------------------------------------------------------
create table public.blocks (
  id             uuid primary key default gen_random_uuid(),
  deck_id        uuid not null references public.decks (id) on delete cascade,
  action_type_id uuid not null references public.action_types (id) on delete restrict,
  label          text,                       -- user's own name; null = use the action type's name
  weekdays       smallint[] not null,        -- 0 = Mon ... 6 = Sun
  start_minute   smallint not null,          -- minutes from local midnight
  duration_min   smallint not null,
  notes          text not null default '',
  position       integer not null default 0,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint blocks_label_len check (label is null or char_length(label) between 1 and 60),
  constraint blocks_weekdays_valid check (
    cardinality(weekdays) between 1 and 7
    and weekdays <@ array[0,1,2,3,4,5,6]::smallint[]
  ),
  constraint blocks_start_valid check (start_minute between 0 and 1439),
  constraint blocks_duration_valid check (duration_min between 1 and 1440)
);
create index blocks_deck_idx on public.blocks (deck_id);
create trigger blocks_updated_at before update on public.blocks
  for each row execute function public.set_updated_at();

------------------------------------------------------------------------------
-- alarm rules
-- Resolution (most specific wins): block rule > action_type rule > 'all' rule.
-- A specific rule with enabled = false mutes that scope even if 'all' is on.
-- No matching rule = no alarm.
------------------------------------------------------------------------------
create table public.alarm_rules (
  id             uuid primary key default gen_random_uuid(),
  owner_id       uuid not null references public.profiles (id) on delete cascade,
  scope          text not null,
  action_type_id uuid references public.action_types (id) on delete cascade,
  block_id       uuid references public.blocks (id) on delete cascade,
  lead_minutes   smallint not null default 0,     -- ring this many minutes before the block starts
  enabled        boolean not null default true,
  created_at     timestamptz not null default now(),
  constraint alarm_rules_scope check (scope in ('all', 'action_type', 'block')),
  constraint alarm_rules_lead check (lead_minutes between 0 and 720),
  constraint alarm_rules_target check (
    (scope = 'all'         and action_type_id is null     and block_id is null) or
    (scope = 'action_type' and action_type_id is not null and block_id is null) or
    (scope = 'block'       and block_id is not null       and action_type_id is null)
  )
);
create unique index alarm_rules_all_key   on public.alarm_rules (owner_id) where scope = 'all';
create unique index alarm_rules_type_key  on public.alarm_rules (owner_id, action_type_id) where scope = 'action_type';
create unique index alarm_rules_block_key on public.alarm_rules (owner_id, block_id) where scope = 'block';

------------------------------------------------------------------------------
-- deck versions: IMMUTABLE snapshots. Sharing, copying and buying always work
-- from a snapshot, never from the live deck. A buyer keeps exactly what they
-- bought even if the creator keeps editing.
-- content = { "blocks": [ { "action_key", "label", "weekdays", "start_minute",
--                           "duration_min", "notes" } ... ] }
------------------------------------------------------------------------------
create table public.deck_versions (
  id           uuid primary key default gen_random_uuid(),
  deck_id      uuid not null references public.decks (id) on delete cascade,
  version      integer not null,
  title        text not null,
  content      jsonb not null,
  published_at timestamptz not null default now(),
  unique (deck_id, version),
  -- coalesce: a missing "blocks" key gives NULL, and a CHECK treats NULL as passing
  constraint deck_versions_content_shape check (coalesce(jsonb_typeof(content -> 'blocks'), '') = 'array')
);

create or replace function public.deck_versions_immutable()
returns trigger language plpgsql as $$
begin
  raise exception 'deck_versions are immutable; publish a new version instead';
end $$;
create trigger deck_versions_no_update before update on public.deck_versions
  for each row execute function public.deck_versions_immutable();

alter table public.decks
  add constraint decks_forked_from_fk
  foreign key (forked_from_version_id) references public.deck_versions (id) on delete set null;

------------------------------------------------------------------------------
-- block completions: progress history (+ how it was verified)
-- verification_level: 0 self-reported, 1 check-in (tap / photo / location),
--                     2 wearable / health data, 3 AI-verified (opt-in)
-- action_type_id is stored here so history survives block edits and deletes.
------------------------------------------------------------------------------
create table public.block_completions (
  id                 uuid primary key default gen_random_uuid(),
  owner_id           uuid not null references public.profiles (id) on delete cascade,
  block_id           uuid references public.blocks (id) on delete set null,
  action_type_id     uuid not null references public.action_types (id) on delete restrict,
  on_date            date not null,
  status             text not null,
  verification_level smallint not null default 0,
  minutes_done       smallint,
  note               text not null default '',
  completed_at       timestamptz not null default now(),
  constraint block_completions_status check (status in ('done', 'partial', 'skipped')),
  constraint block_completions_level check (verification_level between 0 and 3),
  constraint block_completions_minutes check (minutes_done is null or minutes_done between 0 and 1440),
  unique (owner_id, block_id, on_date)
);
create index block_completions_owner_date_idx on public.block_completions (owner_id, on_date);

------------------------------------------------------------------------------
-- Row Level Security
------------------------------------------------------------------------------
alter table public.profiles          enable row level security;
alter table public.action_types      enable row level security;
alter table public.decks             enable row level security;
alter table public.blocks            enable row level security;
alter table public.alarm_rules       enable row level security;
alter table public.deck_versions     enable row level security;
alter table public.block_completions enable row level security;

-- profiles: own row only for now (friend lookup will go through a narrow function later)
create policy profiles_select_own on public.profiles for select using (id = auth.uid());
create policy profiles_update_own on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());

-- action types: everyone signed in sees prebuilt ones; users manage their own
create policy action_types_select on public.action_types for select
  using (owner_id is null or owner_id = auth.uid());
create policy action_types_insert on public.action_types for insert with check (owner_id = auth.uid());
create policy action_types_update on public.action_types for update
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy action_types_delete on public.action_types for delete using (owner_id = auth.uid());

-- decks: owner full access; public decks are readable by any signed-in user
create policy decks_select on public.decks for select
  using (owner_id = auth.uid() or visibility = 'public');
create policy decks_insert on public.decks for insert with check (owner_id = auth.uid());
create policy decks_update on public.decks for update
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy decks_delete on public.decks for delete using (owner_id = auth.uid());

-- blocks: through deck ownership; may only use prebuilt or own action types
create policy blocks_all on public.blocks for all
  using (exists (select 1 from public.decks d where d.id = deck_id and d.owner_id = auth.uid()))
  with check (
    exists (select 1 from public.decks d where d.id = deck_id and d.owner_id = auth.uid())
    and exists (select 1 from public.action_types t
                where t.id = action_type_id and (t.owner_id is null or t.owner_id = auth.uid()))
  );

-- alarm rules: owner only; may only target own blocks / visible action types
create policy alarm_rules_all on public.alarm_rules for all
  using (owner_id = auth.uid())
  with check (
    owner_id = auth.uid()
    and (block_id is null or exists (
          select 1 from public.blocks b join public.decks d on d.id = b.deck_id
          where b.id = block_id and d.owner_id = auth.uid()))
    and (action_type_id is null or exists (
          select 1 from public.action_types t
          where t.id = action_type_id and (t.owner_id is null or t.owner_id = auth.uid())))
  );

-- deck versions: owner reads/publishes; anyone signed in reads versions of public decks.
-- No update / delete policy: snapshots are write-once.
create policy deck_versions_select on public.deck_versions for select
  using (exists (select 1 from public.decks d
                 where d.id = deck_id and (d.owner_id = auth.uid() or d.visibility = 'public')));
create policy deck_versions_insert on public.deck_versions for insert
  with check (exists (select 1 from public.decks d where d.id = deck_id and d.owner_id = auth.uid()));

-- completions: owner only
create policy block_completions_all on public.block_completions for all
  using (owner_id = auth.uid())
  with check (
    owner_id = auth.uid()
    and exists (select 1 from public.action_types t
                where t.id = action_type_id and (t.owner_id is null or t.owner_id = auth.uid()))
  );
