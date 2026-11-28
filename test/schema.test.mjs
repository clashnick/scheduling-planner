// Runs the migration on a real Postgres (PGlite) and checks the rules that matter.
// Supabase provides the `auth` schema and roles; we stub the minimum here.
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const migration = readFileSync(path.join(here, '../supabase/migrations/0001_schedule_engine.sql'), 'utf8');

const db = new PGlite();
await db.exec(`
  create schema auth;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create role authenticated;
`);
await db.exec(migration);
await db.exec(`
  grant usage on schema public, auth to authenticated;
  grant select, insert, update, delete on all tables in schema public to authenticated;
`);

let pass = 0, fail = 0;
const results = [];
function record(name, ok, detail = '') {
  (ok ? pass++ : fail++);
  results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  -> ' + detail}`);
}

async function as(userId, sql, params = []) {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${userId ?? ''}', false); set role authenticated;`);
  return db.query(sql, params);
}
async function expectError(name, userId, sql, params = []) {
  try { await as(userId, sql, params); record(name, false, 'expected an error but statement succeeded'); }
  catch (e) { record(name, true); }
}
async function expectRows(name, userId, sql, params, n) {
  try {
    const r = await as(userId, sql, params);
    record(name, r.rows.length === n, `got ${r.rows.length} rows, wanted ${n}`);
  } catch (e) { record(name, false, e.message); }
}

// ---- signup creates profiles
await db.exec('reset role');
const A = (await db.query(`insert into auth.users (email) values ('a@x.com') returning id`)).rows[0].id;
const B = (await db.query(`insert into auth.users (email) values ('b@x.com') returning id`)).rows[0].id;
const profs = (await db.query(`select id, username from public.profiles order by username`)).rows;
record('signup trigger creates one profile per user', profs.length === 2 && profs.every(p => /^user_[0-9a-f]{10}$/.test(p.username)));

// ---- prebuilt action types visible, seeded
const types = (await as(A, `select key, id from public.action_types where owner_id is null`)).rows;
record('10 prebuilt action types visible to a user', types.length === 10);
const T = Object.fromEntries(types.map(t => [t.key, t.id]));

// ---- A builds a Workout deck
const deck = (await as(A, `insert into public.decks (owner_id, name, focus) values ($1, 'Workout deck', 'workout') returning id`, [A])).rows[0].id;
const blk = (await as(A, `insert into public.blocks (deck_id, action_type_id, label, weekdays, start_minute, duration_min)
                          values ($1, $2, 'Gym', '{0,2,4}', 1080, 60) returning id`, [deck, T.workout])).rows[0].id;
// cross-midnight sleep block is allowed
await as(A, `insert into public.blocks (deck_id, action_type_id, weekdays, start_minute, duration_min)
             values ($1, $2, '{0,1,2,3,4,5,6}', 1380, 480)`, [deck, T.sleep]);
record('blocks (incl. cross-midnight sleep) insert fine', true);

// ---- alarm rules: all / type / block
await as(A, `insert into public.alarm_rules (owner_id, scope, lead_minutes) values ($1, 'all', 10)`, [A]);
await as(A, `insert into public.alarm_rules (owner_id, scope, action_type_id, enabled) values ($1, 'action_type', $2, false)`, [A, T.sleep]);
await as(A, `insert into public.alarm_rules (owner_id, scope, block_id, lead_minutes) values ($1, 'block', $2, 30)`, [A, blk]);
record('alarm rules at all three scopes insert fine', true);

// ---- constraints
await expectError('weekday 7 rejected', A, `insert into public.blocks (deck_id, action_type_id, weekdays, start_minute, duration_min) values ($1,$2,'{7}',60,30)`, [deck, T.study]);
await expectError('empty weekdays rejected', A, `insert into public.blocks (deck_id, action_type_id, weekdays, start_minute, duration_min) values ($1,$2,'{}',60,30)`, [deck, T.study]);
await expectError('start_minute 1440 rejected', A, `insert into public.blocks (deck_id, action_type_id, weekdays, start_minute, duration_min) values ($1,$2,'{1}',1440,30)`, [deck, T.study]);
await expectError('duration 0 rejected', A, `insert into public.blocks (deck_id, action_type_id, weekdays, start_minute, duration_min) values ($1,$2,'{1}',60,0)`, [deck, T.study]);
await expectError('second "all" alarm rule rejected', A, `insert into public.alarm_rules (owner_id, scope) values ($1, 'all')`, [A]);
await expectError('duplicate rule for same action type rejected', A, `insert into public.alarm_rules (owner_id, scope, action_type_id) values ($1,'action_type',$2)`, [A, T.sleep]);
await expectError('scope/target mismatch rejected', A, `insert into public.alarm_rules (owner_id, scope, action_type_id) values ($1,'block',$2)`, [A, T.study]);
await expectError('bad visibility rejected', A, `update public.decks set visibility = 'everyone' where id = $1`, [deck]);
await expectError('bad username rejected', A, `update public.profiles set username = 'A B' where id = $1`, [A]);

// ---- isolation between users
await expectRows('B cannot see A private deck', B, `select id from public.decks`, [], 0);
await expectRows('B cannot see A blocks', B, `select id from public.blocks`, [], 0);
await expectRows('B cannot see A alarm rules', B, `select id from public.alarm_rules`, [], 0);
await expectRows('B sees only own profile', B, `select id from public.profiles`, [], 1);
await expectError('B cannot add a block to A deck', B, `insert into public.blocks (deck_id, action_type_id, weekdays, start_minute, duration_min) values ($1,$2,'{1}',60,30)`, [deck, T.study]);
const upd = await as(B, `update public.decks set name = 'hacked' where id = $1 returning id`, [deck]);
record('B cannot rename A deck (0 rows updated)', upd.rows.length === 0);
const del = await as(B, `delete from public.decks where id = $1 returning id`, [deck]);
record('B cannot delete A deck (0 rows deleted)', del.rows.length === 0);
await expectError('B cannot insert a deck owned by A', B, `insert into public.decks (owner_id, name) values ($1, 'x')`, [A]);

// ---- custom action types
const myType = (await as(A, `insert into public.action_types (owner_id, key, name) values ($1, 'pilates', 'Pilates') returning id`, [A])).rows[0].id;
await expectRows('B cannot see A custom action type', B, `select id from public.action_types where key = 'pilates'`, [], 0);
const bDeck = (await as(B, `insert into public.decks (owner_id, name) values ($1, 'B deck') returning id`, [B])).rows[0].id;
await expectError('B cannot use A custom action type in a block', B, `insert into public.blocks (deck_id, action_type_id, weekdays, start_minute, duration_min)
   values ($1, $2, '{1}', 60, 30)`, [bDeck, myType]);
await expectError('user cannot create a prebuilt (owner null) action type', A, `insert into public.action_types (owner_id, key, name) values (null, 'hack', 'Hack')`);

// ---- versions: snapshot, immutability, visibility
const snapshot = { blocks: [{ action_key: 'workout', label: 'Gym', weekdays: [0, 2, 4], start_minute: 1080, duration_min: 60, notes: '' }] };
const ver = (await as(A, `insert into public.deck_versions (deck_id, version, title, content) values ($1, 1, 'Workout deck v1', $2::jsonb) returning id`, [deck, JSON.stringify(snapshot)])).rows[0].id;
await expectError('deck version content must contain a blocks array', A, `insert into public.deck_versions (deck_id, version, title, content) values ($1, 2, 'bad', '{"x":1}')`, [deck]);
// A user has no update policy, so RLS hides the row (0 rows). The trigger is the second wall,
// for anyone who bypasses RLS (service role, admin, a future buggy policy).
const vupd = await as(A, `update public.deck_versions set title = 'changed' where id = $1 returning id`, [ver]);
record('user cannot update a deck version (0 rows, no policy)', vupd.rows.length === 0);
await db.exec('reset role');
try { await db.query(`update public.deck_versions set title = 'changed' where id = $1`, [ver]); record('trigger blocks updates even without RLS', false, 'update succeeded'); }
catch (e) { record('trigger blocks updates even without RLS', /immutable/.test(e.message), e.message); }
const vdel = await as(A, `delete from public.deck_versions where id = $1 returning id`, [ver]);
record('deck version cannot be deleted by user (no policy)', vdel.rows.length === 0);
await expectRows('B cannot read private deck version', B, `select id from public.deck_versions`, [], 0);
await as(A, `update public.decks set visibility = 'public' where id = $1`, [deck]);
await expectRows('B can read version once the deck is public', B, `select id from public.deck_versions`, [], 1);
await expectRows('B still cannot read blocks of the public deck', B, `select id from public.blocks`, [], 0);

// copy: B creates own deck from the snapshot, remembering provenance
const copy = (await as(B, `insert into public.decks (owner_id, name, forked_from_version_id) values ($1, 'My copy', $2) returning id`, [B, ver])).rows[0].id;
const bt = (await as(B, `select id from public.action_types where key = 'workout' and owner_id is null`)).rows[0].id;
await as(B, `insert into public.blocks (deck_id, action_type_id, label, weekdays, start_minute, duration_min)
             select $1, $2, b->>'label', array(select jsonb_array_elements_text(b->'weekdays')::smallint), (b->>'start_minute')::smallint, (b->>'duration_min')::smallint
             from public.deck_versions v, jsonb_array_elements(v.content->'blocks') b where v.id = $3`, [copy, bt, ver]);
const copied = (await as(B, `select label, weekdays, start_minute from public.blocks where deck_id = $1`, [copy])).rows;
record('B can copy a public deck snapshot into own deck', copied.length === 1 && copied[0].label === 'Gym' && copied[0].start_minute === 1080);

// creator edits live deck afterwards: B's copy and the snapshot do not change
await as(A, `update public.blocks set start_minute = 360 where id = $1`, [blk]);
const still = (await as(B, `select start_minute from public.blocks where deck_id = $1`, [copy])).rows[0].start_minute;
const snapStill = (await as(B, `select content->'blocks'->0->>'start_minute' as s from public.deck_versions where id = $1`, [ver])).rows[0].s;
record('creator edits do not change a copy or a published snapshot', still === 1080 && snapStill === '1080');

// ---- completions
await as(A, `insert into public.block_completions (owner_id, block_id, action_type_id, on_date, status, verification_level) values ($1,$2,$3,'2026-11-09','done',1)`, [A, blk, T.workout]);
await expectError('same block same day cannot be completed twice', A, `insert into public.block_completions (owner_id, block_id, action_type_id, on_date, status) values ($1,$2,$3,'2026-11-09','done')`, [A, blk, T.workout]);
await expectError('verification level 4 rejected', A, `insert into public.block_completions (owner_id, block_id, action_type_id, on_date, status, verification_level) values ($1,$2,$3,'2026-11-10','done',4)`, [A, blk, T.workout]);
await expectRows('B cannot see A completions', B, `select id from public.block_completions`, [], 0);
await as(A, `delete from public.blocks where id = $1`, [blk]);
const hist = (await as(A, `select block_id, action_type_id from public.block_completions`)).rows;
record('history survives deleting the block (block_id null, type kept)', hist.length === 1 && hist[0].block_id === null && hist[0].action_type_id === T.workout);

// ---- active deck + cascade
await as(A, `update public.profiles set active_deck_id = $1 where id = $2`, [deck, A]);
await as(A, `delete from public.decks where id = $1`, [deck]);
const ad = (await as(A, `select active_deck_id from public.profiles where id = $1`, [A])).rows[0].active_deck_id;
record('deleting the active deck clears active_deck_id', ad === null);
await db.exec('reset role');
await db.exec(`delete from auth.users where id = '${A}'`);
const left = (await db.query(`select (select count(*) from public.profiles where id = '${A}')::int as p, (select count(*) from public.alarm_rules where owner_id = '${A}')::int as r`)).rows[0];
record('deleting an account removes profile and rules', left.p === 0 && left.r === 0);

console.log(results.join('\n'));
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
