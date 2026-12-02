-- 0005_category_notes.sql
-- Notes on types (Ажил, Хувийн, …), same shape as goal / task notes (0004).
alter table public.categories add column notes jsonb not null default '[]';
alter table public.categories add constraint categories_notes_array check (jsonb_typeof(notes) = 'array');
