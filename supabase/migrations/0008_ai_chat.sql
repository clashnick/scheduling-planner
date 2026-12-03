-- 0008_ai_chat.sql
-- Daily limit for the AI coach chat, separate from plans (0007), so chatting never uses up the 20 plans.
-- The coach Edge Function calls ai_take_chat_quota() with the user's own login; each message uses one.

create table public.ai_chat_usage (
  user_id uuid not null references public.profiles (id) on delete cascade,
  day     date not null,
  count   integer not null default 0,
  primary key (user_id, day)
);
alter table public.ai_chat_usage enable row level security;
-- no policies: nobody reads or writes this table directly; only the function below touches it

create or replace function public.ai_take_chat_quota(p_limit integer default 60)
returns table (allowed boolean, used integer, max integer)
language plpgsql security definer set search_path = public as $$
declare
  n integer;
  lim integer := least(greatest(coalesce(p_limit, 60), 1), 200);   -- a caller cannot raise it past 200
begin
  if auth.uid() is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  insert into public.ai_chat_usage (user_id, day, count) values (auth.uid(), current_date, 1)
  on conflict (user_id, day) do update set count = ai_chat_usage.count + 1
  where ai_chat_usage.count < lim
  returning ai_chat_usage.count into n;
  if n is null then
    select u.count into n from public.ai_chat_usage u where u.user_id = auth.uid() and u.day = current_date;
    return query select false, n, lim;
  else
    return query select true, n, lim;
  end if;
end $$;

revoke all on function public.ai_take_chat_quota(integer) from public, anon;
grant execute on function public.ai_take_chat_quota(integer) to authenticated;
