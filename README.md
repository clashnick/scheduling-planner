# Goal & Schedule Planner

Personal planner: goals and tasks with deadlines, budgets and postponement,
plus weekly schedules (decks) with alarms. Built to learn architecture.

## Layout
| Path | What | Owner |
|---|---|---|
| `src/app/` | app shell: routing, today, styles | Claude |
| `src/modules/planner/` | goals & tasks screens | Claude |
| `src/modules/calendar/` | month calendar (draws items from any module) | Claude |
| `src/ports/`, `src/adapters/` | storage contract + localStorage (Supabase later) | Claude |
| `core/planner/` | goals/tasks domain rules | Claude |
| `core/schedule/` | decks/blocks/alarms domain rules | Codex |
| `supabase/migrations/` | database schema (SQL) | — |
| `test/` | schema + RLS tests on real Postgres (PGlite) | — |
| `docs/` | design doc, diagrams | — |

Agents only edit files inside their own folder, so they never conflict.

## Commands
```
npm install
npm run dev          # open the app at http://localhost:5173
npm test             # Vitest: domain rules
npm run test:schema  # 39 schema/RLS checks on PGlite
npm run typecheck
npm run test:all     # all of the above
```
