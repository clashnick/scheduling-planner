-- 0003_grants.sql
-- Newer Supabase projects do not give the API roles access to tables created in the
-- SQL Editor. Signed-in users ('authenticated') need table rights; Row Level Security
-- (0001, 0002) still decides WHICH rows each person can touch.
-- Logged-out visitors ('anon') get nothing.

grant usage on schema public to authenticated;

grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- RLS policies call these helpers
grant execute on function public.can_view_goal(uuid), public.can_edit_goal(uuid),
                          public.owns_goal(uuid), public.are_friends(uuid, uuid)
  to authenticated;

-- tables and sequences added by later migrations get the same rights
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant usage, select on sequences to authenticated;
