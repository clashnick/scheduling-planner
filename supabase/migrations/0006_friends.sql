-- 0006_friends.sql
-- Friends + accountability partners: find people, and clean up shares on unfriend.
-- Tables and access rules were created in 0002 (friendships, goal_members, events).

------------------------------------------------------------------------------
-- find people
--   * exact username: anyone signed in can find anyone (you were told the name)
--   * beginning of username / display name: only people who chose discoverable
-- Runs as definer so a private profile can be found by its exact name without
-- opening the profiles table to everyone. Returns only id, username, display name.
------------------------------------------------------------------------------
create or replace function public.search_profiles(q text)
returns table (id uuid, username text, display_name text)
language sql stable security definer set search_path = public as $$
  select p.id, p.username, p.display_name
  from public.profiles p
  where auth.uid() is not null
    and p.id <> auth.uid()
    and char_length(trim(q)) >= 3
    and (
      p.username = lower(trim(q))
      or (p.discoverable and (p.username like lower(trim(q)) || '%' or p.display_name ilike trim(q) || '%'))
    )
  order by (p.username = lower(trim(q))) desc, p.username
  limit 10
$$;

revoke all on function public.search_profiles(text) from public, anon;
grant execute on function public.search_profiles(text) to authenticated;

------------------------------------------------------------------------------
-- unfriend = stop sharing goals with each other, both directions
------------------------------------------------------------------------------
create or replace function public.friendships_unshare()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  delete from public.goal_members m
  using public.goals g
  where g.id = m.goal_id
    and ((g.owner_id = old.requester_id and m.user_id = old.addressee_id)
      or (g.owner_id = old.addressee_id and m.user_id = old.requester_id));
  return old;
end $$;

create trigger friendships_unshare after delete on public.friendships
  for each row execute function public.friendships_unshare();
