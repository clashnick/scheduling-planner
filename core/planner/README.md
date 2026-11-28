# core/planner

Pure TypeScript rules for goals and tasks (no UI, no network).
Owner: Claude (step 2).

- urgency colours (1/3 rule, overdue, goal overdue)
- postponement cascade (returns a plan, never mutates)
- goal deadline extension
- budget roll-up

`today` is always a parameter, never read from the clock.
