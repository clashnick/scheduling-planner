-- 0004_notes.sql
-- Running notes on goals and tasks: [{ "id", "text", "at", "edited"? }, ...]
-- Stored inside the row (like history / extensions), so a note syncs with its goal or task.
-- Older app versions that do not send this column leave it untouched.

alter table public.goals add column notes jsonb not null default '[]';
alter table public.goals add constraint goals_notes_array check (jsonb_typeof(notes) = 'array');

alter table public.tasks add column notes jsonb not null default '[]';
alter table public.tasks add constraint tasks_notes_array check (jsonb_typeof(notes) = 'array');
