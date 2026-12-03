-- 0007_ai.sql
-- Daily limit for AI planning (protects the free Gemini quota).
-- The plan-goal Edge Function calls ai_take_quota() with the user's own login;
-- each call uses one plan from today's allowance.

create table public.ai_usage (
  user_id uuid not null references public.profiles (id) on delete cascade,
  day     date not null,
  count   integer not null default 0,
  primary key (user_id, day)
);
alter table public.ai_usage enable row level security;
-- no policies: nobody reads or writes this table directly; only the function below touches it

create or replace function public.ai_take_quota(p_limit integer default 20)
returns table (allowed boolean, used integer, max integer)
language plpgsql security definer set search_path = public as $$
declare
  n integer;
  lim integer := least(greatest(coalesce(p_limit, 20), 1), 50);   -- a caller cannot raise it past 50
begin
  if auth.uid() is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  insert into public.ai_usage (user_id, day, count) values (auth.uid(), current_date, 1)
  on conflict (user_id, day) do update set count = ai_usage.count + 1
  where ai_usage.count < lim
  returning ai_usage.count into n;
  if n is null then                     -- already at the limit: nothing was added
    select u.count into n from public.ai_usage u where u.user_id = auth.uid() and u.day = current_date;
    return query select false, n, lim;
  else
    return query select true, n, lim;
  end if;
end $$;

revoke all on function public.ai_take_quota(integer) from public, anon;
grant execute on function public.ai_take_quota(integer) to authenticated;
