-- 0002_planner.sql
-- Planner data in the cloud: categories (types) -> goals -> tasks (any depth),
-- friends, goal sharing, and an append-only event log.
--
-- Sync model (offline-first)
--   * The phone creates ids itself (uuid), so rows can be made offline.
--   * changed_at  = when the user made the edit (device clock). Decides conflicts:
--                   an update carrying an OLDER changed_at than the stored row is
--                   silently skipped, so the newest edit wins per row.
--   * updated_at  = when the server stored it (server clock). Devices pull
--                   "everything with updated_at > my last pull".
--   * deleted_at  = soft delete, so deletions reach the other devices too.
--
-- Access
--   * A goal is visible to its owner and to its members (goal_members).
--   * Members are 'viewer' (accountability partner) or 'editor' (co-op, later).
--   * Only accepted friends can be added as members.

------------------------------------------------------------------------------
-- shared trigger: newest edit wins, server stamps updated_at
------------------------------------------------------------------------------
create or replace function public.sync_guard()
returns trigger language plpgsql as $$
begin
  if tg_op = 'UPDATE' and new.changed_at < old.changed_at then
    return null;                      -- stale edit from a device that was offline: ignore
  end if;
  new.updated_at = now();
  return new;
end $$;

------------------------------------------------------------------------------
-- categories (Ажил, Хувийн, Freelance...)
------------------------------------------------------------------------------
create table public.categories (
  id          uuid primary key,
  owner_id    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name        text not null,
  icon        text not null default 'star',
  color       smallint not null default 0,
  position    integer not null default 0,
  changed_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz,
  constraint categories_name_len check (char_length(name) between 1 and 40),
  constraint categories_color_range check (color between 0 and 5),
  constraint categories_id_owner unique (id, owner_id)
);
create index categories_owner_updated on public.categories (owner_id, updated_at);
create trigger categories_sync before insert or update on public.categories
  for each row execute function public.sync_guard();

------------------------------------------------------------------------------
-- goals
------------------------------------------------------------------------------
create table public.goals (
  id          uuid primary key,
  owner_id    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  category_id uuid,
  name        text not null,
  start_on    date not null,
  deadline    date not null,
  color       smallint not null default 0,
  budget      bigint not null default 0,
  extensions  jsonb not null default '[]',
  copied_from uuid,                      -- "copy a friend's plan": where it came from
  changed_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz,
  constraint goals_name_len check (char_length(name) between 1 and 120),
  constraint goals_dates check (deadline >= start_on),
  constraint goals_color_range check (color between 0 and 5),
  constraint goals_budget_positive check (budget >= 0),
  constraint goals_extensions_array check (jsonb_typeof(extensions) = 'array'),
  -- a goal can only use its owner's own categories
  constraint goals_category_fk foreign key (category_id, owner_id)
    references public.categories (id, owner_id) on delete set null (category_id)
);
create index goals_owner_updated on public.goals (owner_id, updated_at);
create trigger goals_sync before insert or update on public.goals
  for each row execute function public.sync_guard();

-- an editor may change a goal, but never take it over
create or replace function public.goals_keep_owner()
returns trigger language plpgsql as $$
begin
  if new.owner_id is distinct from old.owner_id then
    raise exception 'goal owner cannot change';
  end if;
  return new;
end $$;
create trigger goals_keep_owner before update of owner_id on public.goals
  for each row execute function public.goals_keep_owner();

------------------------------------------------------------------------------
-- friends
------------------------------------------------------------------------------
create table public.friendships (
  requester_id uuid not null references public.profiles (id) on delete cascade,
  addressee_id uuid not null references public.profiles (id) on delete cascade,
  status       text not null default 'pending',
  created_at   timestamptz not null default now(),
  accepted_at  timestamptz,
  primary key (requester_id, addressee_id),
  constraint friendships_not_self check (requester_id <> addressee_id),
  constraint friendships_status check (status in ('pending', 'accepted'))
);
-- one friendship per pair, whichever side asked first
create unique index friendships_pair on public.friendships
  (least(requester_id, addressee_id), greatest(requester_id, addressee_id));

create or replace function public.are_friends(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.friendships
    where status = 'accepted'
      and ((requester_id = a and addressee_id = b) or (requester_id = b and addressee_id = a))
  )
$$;

------------------------------------------------------------------------------
-- goal sharing
------------------------------------------------------------------------------
create table public.goal_members (
  goal_id   uuid not null references public.goals (id) on delete cascade,
  user_id   uuid not null references public.profiles (id) on delete cascade,
  role      text not null default 'viewer',
  added_at  timestamptz not null default now(),
  primary key (goal_id, user_id),
  constraint goal_members_role check (role in ('viewer', 'editor'))
);
create index goal_members_user on public.goal_members (user_id);

-- security definer: policies call these, and they must not re-trigger RLS on the same tables
create or replace function public.can_view_goal(g uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.goals where id = g and owner_id = auth.uid())
      or exists (select 1 from public.goal_members where goal_id = g and user_id = auth.uid())
$$;

create or replace function public.can_edit_goal(g uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.goals where id = g and owner_id = auth.uid())
      or exists (select 1 from public.goal_members
                 where goal_id = g and user_id = auth.uid() and role = 'editor')
$$;

create or replace function public.owns_goal(g uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.goals where id = g and owner_id = auth.uid())
$$;

------------------------------------------------------------------------------
-- tasks (subtasks via parent_id, any depth)
------------------------------------------------------------------------------
create table public.tasks (
  id          uuid primary key,
  goal_id     uuid not null references public.goals (id) on delete cascade,
  parent_id   uuid references public.tasks (id) on delete cascade,
  position    integer not null default 0,
  name        text not null,
  detail      text not null default '',
  start_on    date not null,
  end_on      date not null,
  done        boolean not null default false,
  done_on     date,
  created_on  date not null default current_date,
  budget      bigint not null default 0,
  history     jsonb not null default '[]',   -- postpone / shift entries
  assignee_id uuid references public.profiles (id) on delete set null,  -- co-op
  created_by  uuid default auth.uid() references public.profiles (id) on delete set null,
  changed_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz,
  constraint tasks_name_len check (char_length(name) between 1 and 200),
  constraint tasks_dates check (end_on >= start_on),
  constraint tasks_done_on check (done or done_on is null),
  constraint tasks_budget_positive check (budget >= 0),
  constraint tasks_history_array check (jsonb_typeof(history) = 'array'),
  constraint tasks_not_own_parent check (parent_id is null or parent_id <> id)
);
create index tasks_goal_updated on public.tasks (goal_id, updated_at);
create index tasks_parent on public.tasks (parent_id);
create trigger tasks_sync before insert or update on public.tasks
  for each row execute function public.sync_guard();

-- a subtask must live in the same goal as its parent
create or replace function public.tasks_same_goal()
returns trigger language plpgsql as $$
begin
  if new.parent_id is not null
     and (select goal_id from public.tasks where id = new.parent_id) is distinct from new.goal_id then
    raise exception 'parent task belongs to another goal';
  end if;
  return new;
end $$;
create trigger tasks_same_goal before insert or update of parent_id, goal_id on public.tasks
  for each row execute function public.tasks_same_goal();

------------------------------------------------------------------------------
-- events: append-only log (friend feed, AI history, slip warnings)
------------------------------------------------------------------------------
create table public.events (
  id         bigint generated always as identity primary key,
  client_id  uuid not null unique,                 -- made on the device; a retried send is not duplicated
  actor_id   uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  goal_id    uuid references public.goals (id) on delete cascade,
  task_id    uuid,                                 -- no FK: the log outlives deleted tasks
  kind       text not null,                        -- 'task.completed', 'task.postponed', 'goal.created'...
  data       jsonb not null default '{}',
  at         timestamptz not null default now(),   -- when it happened (device clock)
  created_at timestamptz not null default now(),   -- when the server got it
  constraint events_kind_format check (kind ~ '^[a-z]+\.[a-z_]+$'),
  constraint events_data_object check (jsonb_typeof(data) = 'object')
);
create index events_goal_created on public.events (goal_id, created_at);
create index events_actor_created on public.events (actor_id, created_at);

------------------------------------------------------------------------------
-- RLS
------------------------------------------------------------------------------
alter table public.categories   enable row level security;
alter table public.goals        enable row level security;
alter table public.tasks        enable row level security;
alter table public.friendships  enable row level security;
alter table public.goal_members enable row level security;
alter table public.events       enable row level security;

-- profiles: also see people you are connected with, or who chose to be findable
create policy profiles_select_related on public.profiles for select using (
  discoverable
  or exists (select 1 from public.friendships f
             where (f.requester_id = auth.uid() and f.addressee_id = profiles.id)
                or (f.addressee_id = auth.uid() and f.requester_id = profiles.id))
);

-- categories: private to the owner
create policy categories_all on public.categories for all
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- goals: owner does everything; members read; editors update
create policy goals_select on public.goals for select
  using (owner_id = auth.uid() or public.can_view_goal(id));
create policy goals_insert on public.goals for insert
  with check (owner_id = auth.uid());
create policy goals_update on public.goals for update
  using (public.can_edit_goal(id)) with check (public.can_edit_goal(id));
create policy goals_delete on public.goals for delete
  using (owner_id = auth.uid());

-- tasks: follow their goal
create policy tasks_select on public.tasks for select using (public.can_view_goal(goal_id));
create policy tasks_insert on public.tasks for insert with check (public.can_edit_goal(goal_id));
create policy tasks_update on public.tasks for update
  using (public.can_edit_goal(goal_id)) with check (public.can_edit_goal(goal_id));
create policy tasks_delete on public.tasks for delete using (public.owns_goal(goal_id));

-- friendships: both sides see it; you can only ask as yourself; only the asked side accepts
create policy friendships_select on public.friendships for select
  using (auth.uid() in (requester_id, addressee_id));
create policy friendships_insert on public.friendships for insert
  with check (requester_id = auth.uid() and status = 'pending' and accepted_at is null);
create policy friendships_accept on public.friendships for update
  using (addressee_id = auth.uid())
  with check (addressee_id = auth.uid() and status = 'accepted');
create policy friendships_delete on public.friendships for delete
  using (auth.uid() in (requester_id, addressee_id));

-- goal members: owner shares with accepted friends; members see themselves; anyone can leave
create policy goal_members_select on public.goal_members for select
  using (user_id = auth.uid() or public.owns_goal(goal_id));
create policy goal_members_insert on public.goal_members for insert
  with check (public.owns_goal(goal_id) and public.are_friends(auth.uid(), user_id));
create policy goal_members_update on public.goal_members for update
  using (public.owns_goal(goal_id)) with check (public.owns_goal(goal_id));
create policy goal_members_delete on public.goal_members for delete
  using (user_id = auth.uid() or public.owns_goal(goal_id));

-- events: write only as yourself, on goals you can see; read your own and your shared goals'
create policy events_select on public.events for select
  using (actor_id = auth.uid() or (goal_id is not null and public.can_view_goal(goal_id)));
create policy events_insert on public.events for insert
  with check (actor_id = auth.uid() and (goal_id is null or public.can_view_goal(goal_id)));
-- no update / delete policy: the log is append-only

------------------------------------------------------------------------------
-- realtime: phone and web see each other's changes live (Supabase only)
------------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table
      public.categories, public.goals, public.tasks, public.goal_members, public.events;
  end if;
end $$;
