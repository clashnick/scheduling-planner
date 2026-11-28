# Goal & Schedule Planner

Personal planner: goals and tasks with deadlines, budgets and postponement,
plus weekly schedules (decks) with alarms. Built to learn architecture.

## Layout
| Path | What | Owner |
|---|---|---|
| `core/planner/` | goals/tasks domain rules | Claude |
| `core/schedule/` | decks/blocks/alarms domain rules | Codex |
| `supabase/migrations/` | database schema (SQL) | — |
| `test/` | schema + RLS tests on real Postgres (PGlite) | — |
| `docs/` | design doc, diagrams | — |

Agents only edit files inside their own folder, so they never conflict.

## Commands
```
npm install
npm test             # Vitest: domain rules
npm run test:schema  # 39 schema/RLS checks on PGlite
npm run typecheck
npm run test:all     # all of the above
```
