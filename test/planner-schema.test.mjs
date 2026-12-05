// Runs 0001 + 0002 on a real Postgres (PGlite) and checks sync rules, sharing and RLS.
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const sql = (f) => readFileSync(path.join(here, '../supabase/migrations', f), 'utf8');

const db = new PGlite();
await db.exec(`
  create schema auth;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create role authenticated;
  create role anon;
`);
await db.exec(sql('0001_schedule_engine.sql'));
await db.exec(sql('0002_planner.sql'));
await db.exec(`grant usage on schema auth to authenticated;`);   // Supabase provides this
await db.exec(sql('0003_grants.sql'));
await db.exec(sql('0004_notes.sql'));
await db.exec(sql('0005_category_notes.sql'));
await db.exec(sql('0006_friends.sql'));
await db.exec(sql('0007_ai.sql'));
await db.exec(sql('0008_ai_chat.sql'));

let pass = 0, fail = 0;
const out = [];
const record = (name, ok, detail = '') => { ok ? pass++ : fail++; out.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  -> ' + detail}`); };
async function as(user, q, p = []) {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${user ?? ''}', false); set role authenticated;`);
  return db.query(q, p);
}
async function expectError(name, user, q, p = []) {
  try { await as(user, q, p); record(name, false, 'expected an error'); } catch { record(name, true); }
}
async function count(user, q, p = []) { return (await as(user, q, p)).rows.length; }
const uuid = () => crypto.randomUUID();

await db.exec('reset role');
const mk = async (e) => (await db.query(`insert into auth.users (email) values ($1) returning id`, [e])).rows[0].id;
const A = await mk('a@x.com'), B = await mk('b@x.com'), C = await mk('c@x.com');

// ---------------------------------------------------------------- A's own data
const cat = uuid(), goal = uuid(), t1 = uuid(), t1a = uuid(), t2 = uuid();
await as(A, `insert into public.categories (id, name, icon, color) values ($1, 'Ажил', 'briefcase', 3)`, [cat]);
await as(A, `insert into public.goals (id, category_id, name, start_on, deadline) values ($1, $2, 'IELTS 7.0', '2026-12-01', '2027-05-01')`, [goal, cat]);
await as(A, `insert into public.tasks (id, goal_id, name, start_on, end_on) values ($1, $2, 'Listening', '2026-12-01', '2027-01-15')`, [t1, goal]);
await as(A, `insert into public.tasks (id, goal_id, parent_id, name, start_on, end_on) values ($1, $2, $3, 'Mock test 1', '2026-12-05', '2026-12-10')`, [t1a, goal, t1]);
await as(A, `insert into public.tasks (id, goal_id, name, start_on, end_on) values ($1, $2, 'Writing', '2027-01-16', '2027-03-01')`, [t2, goal]);
record('owner creates category, goal and nested tasks', (await count(A, `select id from public.tasks`)) === 3);
const owner = (await as(A, `select owner_id from public.goals where id = $1`, [goal])).rows[0].owner_id;
record('owner_id defaults to the signed-in user', owner === A);

// ---------------------------------------------------------------- isolation
record('stranger sees no categories', (await count(B, `select id from public.categories`)) === 0);
record('stranger sees no goals', (await count(B, `select id from public.goals`)) === 0);
record('stranger sees no tasks', (await count(B, `select id from public.tasks`)) === 0);
await expectError('stranger cannot add a task to the goal', B, `insert into public.tasks (id, goal_id, name, start_on, end_on) values ($1,$2,'x','2026-12-01','2026-12-02')`, [uuid(), goal]);
await expectError('stranger cannot upsert over an existing goal id', B,
  `insert into public.goals (id, name, start_on, deadline) values ($1, 'mine now', '2026-12-01', '2026-12-02')
   on conflict (id) do update set name = excluded.name`, [goal]);
record('stranger update changes 0 rows', (await count(B, `update public.tasks set name = 'x' where id = $1 returning id`, [t1])) === 0);

// ---------------------------------------------------------------- integrity
const bCat = uuid();
await as(B, `insert into public.categories (id, name) values ($1, 'B type')`, [bCat]);
await expectError("goal cannot use someone else's category", A,
  `insert into public.goals (id, category_id, name, start_on, deadline) values ($1, $2, 'x', '2026-12-01', '2026-12-02')`, [uuid(), bCat]);
const goal2 = uuid();
await as(A, `insert into public.goals (id, name, start_on, deadline) values ($1, 'Other', '2026-12-01', '2026-12-31')`, [goal2]);
await expectError('subtask parent must be in the same goal', A,
  `insert into public.tasks (id, goal_id, parent_id, name, start_on, end_on) values ($1, $2, $3, 'x', '2026-12-01', '2026-12-02')`, [uuid(), goal2, t1]);
await expectError('end before start rejected', A,
  `insert into public.tasks (id, goal_id, name, start_on, end_on) values ($1, $2, 'x', '2026-12-05', '2026-12-01')`, [uuid(), goal]);
await expectError('done_on without done rejected', A, `update public.tasks set done_on = '2026-12-02' where id = $1`, [t2]);
await expectError('color 6 rejected', A, `update public.categories set color = 6 where id = $1`, [cat]);

// the app sends a batch in one upsert: parent and child in the same statement must work
const bp = uuid(), bc = uuid();
try {
  await as(A, `insert into public.tasks (id, goal_id, parent_id, position, name, start_on, end_on) values
     ($1, $3, null, 9, 'batch parent', '2026-12-01', '2026-12-02'),
     ($2, $3, $1, 0, 'batch child', '2026-12-01', '2026-12-02')
   on conflict (id) do update set name = excluded.name, changed_at = excluded.changed_at`, [bp, bc, goal]);
  record('parent and child in one batch upsert', (await count(A, `select id from public.tasks where id in ($1, $2)`, [bp, bc])) === 2);
} catch (e) { record('parent and child in one batch upsert', false, e.message); }
await as(A, `delete from public.tasks where id = $1`, [bp]);

// ---------------------------------------------------------------- sync rules
const before = (await as(A, `select updated_at from public.tasks where id = $1`, [t1])).rows[0].updated_at;
await as(A, `update public.tasks set name = 'Listening (new)', changed_at = '2099-01-01T12:00:00Z' where id = $1`, [t1]);
// a phone that was offline sends an edit made earlier: it must not overwrite the newer one
await as(A, `update public.tasks set name = 'Listening (old offline edit)', changed_at = '2099-01-01T10:00:00Z' where id = $1`, [t1]);
const row = (await as(A, `select name, updated_at from public.tasks where id = $1`, [t1])).rows[0];
record('newest edit wins: stale offline edit is ignored', row.name === 'Listening (new)', row.name);
record('server stamps updated_at on write', row.updated_at >= before);
await as(A, `update public.tasks set name = 'Listening v3', changed_at = '2099-01-01T13:00:00Z' where id = $1`, [t1]);
record('a newer edit still applies', (await as(A, `select name from public.tasks where id = $1`, [t1])).rows[0].name === 'Listening v3');
await as(A, `update public.tasks set deleted_at = now(), changed_at = '2099-01-01T14:00:00Z' where id = $1`, [t2]);
record('soft delete keeps the row so other devices learn about it',
  (await count(A, `select id from public.tasks where id = $1 and deleted_at is not null`, [t2])) === 1);
const pulled = await count(A, `select id from public.tasks where updated_at > $1`, [before]);
record('pull by updated_at returns changed rows', pulled >= 2, `got ${pulled}`);

// ---------------------------------------------------------------- notes (0004)
await as(A, `update public.tasks set notes = '[{"id":"n1","text":"Section 2 хэцүү","at":"2026-12-01T09:00:00Z"}]', changed_at = '2099-02-01T00:00:00Z' where id = $1`, [t1]);
record('notes are stored on a task', (await as(A, `select notes->0->>'text' as t from public.tasks where id = $1`, [t1])).rows[0].t === 'Section 2 хэцүү');
await expectError('notes must be a list', A, `update public.goals set notes = '{"text":"x"}' where id = $1`, [goal]);
// an older app version upserts the row without the notes column: the notes survive
await as(A, `insert into public.tasks (id, goal_id, name, start_on, end_on, changed_at) values ($1, $2, 'Listening v4', '2026-12-01', '2027-01-15', '2099-02-02T00:00:00Z')
   on conflict (id) do update set name = excluded.name, changed_at = excluded.changed_at`, [t1, goal]);
record('an old app version saving the task keeps its notes',
  (await as(A, `select jsonb_array_length(notes) as n from public.tasks where id = $1`, [t1])).rows[0].n === 1);
await as(A, `update public.categories set notes = '[{"id":"c1","text":"Q1 зорилтууд","at":"2026-12-03T09:00:00Z"}]', changed_at = '2099-02-03T00:00:00Z' where id = $1`, [cat]);
record('types can have notes too', (await as(A, `select jsonb_array_length(notes) as n from public.categories where id = $1`, [cat])).rows[0].n === 1);
record('goals start with an empty notes list', (await as(A, `select notes from public.goals where id = $1`, [goal])).rows[0].notes.length === 0);

// ---------------------------------------------------------------- search (0006)
await db.exec('reset role');
await db.query(`update public.profiles set username = 'bat', display_name = 'Бат' where id = $1`, [B]);
await db.query(`update public.profiles set username = 'dorj_99', display_name = 'Дорж' where id = $1`, [C]);
const found = async (user, q) => (await as(user, `select username from public.search_profiles($1)`, [q])).rows.map((r) => r.username);
record('exact username finds a private profile', JSON.stringify(await found(A, 'bat')) === '["bat"]');
record('search ignores case and spaces', JSON.stringify(await found(A, '  BAT ')) === '["bat"]');
record('part of a private name finds nothing', (await found(A, 'dor')).length === 0);
record('fewer than 3 letters finds nothing', (await found(A, 'ba')).length === 0);
record('you never find yourself', (await found(B, 'bat')).length === 0);
await db.exec('reset role');
await db.query(`update public.profiles set discoverable = true where id = $1`, [C]);
record('a discoverable profile is found by its beginning', JSON.stringify(await found(A, 'dor')) === '["dorj_99"]');
record('…or by display name', JSON.stringify(await found(A, 'Дор')) === '["dorj_99"]');
await db.exec('reset role');
await db.query(`update public.profiles set discoverable = false where id = $1`, [C]);
try { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false); set role anon;`); await db.query(`select * from public.search_profiles('bat')`); record('logged-out visitors cannot search', false, 'no error'); }
catch { record('logged-out visitors cannot search', true); }

// ---------------------------------------------------------------- friends
await expectError('cannot befriend yourself', A, `insert into public.friendships (requester_id, addressee_id) values ($1, $1)`, [A]);
await expectError('cannot send a request as someone else', C, `insert into public.friendships (requester_id, addressee_id) values ($1, $2)`, [A, B]);
await expectError('cannot create a request already accepted', B, `insert into public.friendships (requester_id, addressee_id, status) values ($1, $2, 'accepted')`, [B, A]);
await as(B, `insert into public.friendships (requester_id, addressee_id) values ($1, $2)`, [B, A]);
await expectError('reverse duplicate request rejected', A, `insert into public.friendships (requester_id, addressee_id) values ($1, $2)`, [A, B]);
record('requester cannot accept own request',
  (await count(B, `update public.friendships set status = 'accepted' returning requester_id`)) === 0);
record('C cannot see the A-B request', (await count(C, `select 1 from public.friendships`)) === 0);
record('pending request lets both see each other profile',
  (await count(A, `select id from public.profiles where id = $1`, [B])) === 1 &&
  (await count(B, `select id from public.profiles where id = $1`, [A])) === 1);
record('unconnected user cannot see a private profile', (await count(C, `select id from public.profiles where id = $1`, [A])) === 0);
await as(A, `update public.profiles set discoverable = true where id = $1`, [A]);
record('discoverable profile can be found', (await count(C, `select id from public.profiles where id = $1`, [A])) === 1);

// sharing before accept: not friends yet
await expectError('cannot share a goal with a pending friend', A, `insert into public.goal_members (goal_id, user_id) values ($1, $2)`, [goal, B]);
await as(A, `update public.friendships set status = 'accepted', accepted_at = now() where requester_id = $1`, [B]);
await expectError('cannot share a goal with a non-friend', A, `insert into public.goal_members (goal_id, user_id) values ($1, $2)`, [goal, C]);

// ---------------------------------------------------------------- accountability partner (viewer)
await as(A, `insert into public.goal_members (goal_id, user_id) values ($1, $2)`, [goal, B]);
await expectError('friend cannot add themselves to a goal', C, `insert into public.goal_members (goal_id, user_id) values ($1, $2)`, [goal, C]);
record('viewer sees the shared goal', (await count(B, `select id from public.goals where id = $1`, [goal])) === 1);
record('viewer sees only the shared goal, not the others', (await count(B, `select id from public.goals where owner_id = $1`, [A])) === 1);
record('viewer sees its tasks', (await count(B, `select id from public.tasks where goal_id = $1`, [goal])) === 3);
record("viewer does not see the owner's categories", (await count(B, `select id from public.categories where owner_id = $1`, [A])) === 0);
record('viewer cannot edit a task', (await count(B, `update public.tasks set done = true where id = $1 returning id`, [t1])) === 0);
await expectError('viewer cannot add a task', B, `insert into public.tasks (id, goal_id, name, start_on, end_on) values ($1,$2,'x','2026-12-01','2026-12-02')`, [uuid(), goal]);
record('viewer cannot make themselves editor',
  (await count(B, `update public.goal_members set role = 'editor' where user_id = $1 returning 1`, [B])) === 0);
const role = (await as(A, `select role from public.goal_members where user_id = $1`, [B])).rows[0].role;
record('viewer role unchanged after self-promotion attempt', role === 'viewer');

// ---------------------------------------------------------------- co-op (editor)
await as(A, `update public.goal_members set role = 'editor' where goal_id = $1 and user_id = $2`, [goal, B]);
record('editor can edit a task', (await count(B, `update public.tasks set done = true, done_on = '2026-12-03', changed_at = '2099-01-02T00:00:00Z' where id = $1 returning id`, [t1a])) === 1);
await as(B, `insert into public.tasks (id, goal_id, name, start_on, end_on, assignee_id) values ($1, $2, 'Book exam', '2026-12-01', '2026-12-05', $3)`, [uuid(), goal, B]);
record('editor can add a task assigned to self', true);
await expectError('editor cannot take over the goal', B, `update public.goals set owner_id = $1 where id = $2`, [B, goal]);
record('editor cannot delete the goal', (await count(B, `delete from public.goals where id = $1 returning id`, [goal])) === 0);
record('editor cannot hard-delete tasks', (await count(B, `delete from public.tasks where id = $1 returning id`, [t1a])) === 0);

// ---------------------------------------------------------------- events
const ev = uuid();
await as(A, `insert into public.events (client_id, goal_id, task_id, kind, data) values ($1, $2, $3, 'task.postponed', '{"days":3}')`, [ev, goal, t1]);
await expectError('same event sent twice is rejected (idempotent retry)', A, `insert into public.events (client_id, goal_id, kind) values ($1, $2, 'task.postponed')`, [ev, goal]);
await expectError('bad event kind rejected', A, `insert into public.events (client_id, goal_id, kind) values ($1, $2, 'Postponed!')`, [uuid(), goal]);
await expectError('cannot write an event as someone else', B, `insert into public.events (client_id, actor_id, goal_id, kind) values ($1, $2, $3, 'task.completed')`, [uuid(), A, goal]);
await expectError('cannot log events on a goal you cannot see', C, `insert into public.events (client_id, goal_id, kind) values ($1, $2, 'task.completed')`, [uuid(), goal]);
record("member sees the owner's events on the shared goal", (await count(B, `select id from public.events where goal_id = $1`, [goal])) === 1);
record('outsider sees no events', (await count(C, `select id from public.events`)) === 0);
record('events cannot be edited', (await count(A, `update public.events set kind = 'x.y' returning id`)) === 0);
record('events cannot be deleted', (await count(A, `delete from public.events returning id`)) === 0);

// ---------------------------------------------------------------- leaving and unfriending
await as(B, `delete from public.goal_members where goal_id = $1 and user_id = $2`, [goal, B]);
record('member can leave and then loses access', (await count(B, `select id from public.goals where id = $1`, [goal])) === 0);
// re-share, then unfriend: the share must go too
await as(A, `insert into public.goal_members (goal_id, user_id) values ($1, $2)`, [goal, B]);
record('shared again while friends', (await count(B, `select id from public.goals where id = $1`, [goal])) === 1);
await as(A, `delete from public.friendships where requester_id = $1`, [B]);
record('either side can remove the friendship', (await count(B, `select 1 from public.friendships`)) === 0);
record('unfriending stops sharing goals', (await count(B, `select id from public.goals where id = $1`, [goal])) === 0);

// ---------------------------------------------------------------- AI daily limit (0007)
const take = async (user, lim) => (await as(user, `select * from public.ai_take_quota($1)`, [lim])).rows[0];
const r1 = await take(B, 3), r2 = await take(B, 3), r3 = await take(B, 3), r4 = await take(B, 3);
record('AI quota counts up to the limit', r1.allowed && r2.allowed && r3.allowed && r3.used === 3, JSON.stringify([r1, r2, r3]));
record('AI quota refuses past the limit and does not count it', r4.allowed === false && r4.used === 3, JSON.stringify(r4));
record("one user's limit does not affect another", (await take(C, 3)).used === 1);
record('a caller cannot raise the limit past 50', (await take(C, 1000)).max === 50);
record('usage table is not readable directly', (await count(B, `select 1 from public.ai_usage`)) === 0);
await expectError('usage table cannot be edited directly', B, `insert into public.ai_usage (user_id, day, count) values ($1, current_date, -100)`, [B]);
try { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false); set role anon;`); await db.query(`select * from public.ai_take_quota(5)`); record('logged-out cannot use AI quota', false, 'no error'); }
catch { record('logged-out cannot use AI quota', true); }

// ---------------------------------------------------------------- AI chat limit (0008)
const chat = async (user, lim) => (await as(user, `select * from public.ai_take_chat_quota($1)`, [lim])).rows[0];
const c1 = await chat(B, 2), c2 = await chat(B, 2), c3 = await chat(B, 2);
record('chat quota counts up to its limit and stops', c1.allowed && c2.allowed && c2.used === 2 && c3.allowed === false && c3.used === 2, JSON.stringify([c1, c2, c3]));
const afterChat = await take(B, 50);   // B used 3 plans above, then 2 chat messages: the next plan is the 4th, not the 6th
record('chat messages do not use up AI plans', afterChat.used === 4, JSON.stringify(afterChat));
record('a caller cannot raise the chat limit past 200', (await chat(C, 100000)).max === 200);
record('chat usage table is not readable directly', (await count(B, `select 1 from public.ai_chat_usage`)) === 0);
await expectError('chat usage table cannot be edited directly', B, `insert into public.ai_chat_usage (user_id, day, count) values ($1, current_date, -100)`, [B]);

// ---------------------------------------------------------------- account deletion
await db.exec('reset role');
await db.exec(`delete from auth.users where id = '${A}'`);
const left = (await db.query(`select (select count(*) from public.goals where owner_id = '${A}')::int g,
                                     (select count(*) from public.tasks where goal_id = '${goal}')::int t,
                                     (select count(*) from public.events where actor_id = '${A}')::int e`)).rows[0];
record('deleting an account removes its goals, tasks and events', left.g === 0 && left.t === 0 && left.e === 0, JSON.stringify(left));

console.log(out.join('\n'));
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
