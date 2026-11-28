# core/schedule

Pure TypeScript rules for decks, blocks and alarms (no UI, no network).
Owner: Codex (step 3). Contract: `types.ts` + spec, written before work starts.

- expand a deck into one week of occurrences
  (a block that crosses midnight belongs to its start day)
- resolve alarm rules: block > action_type > all; enabled=false mutes that scope
