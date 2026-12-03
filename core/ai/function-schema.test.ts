import { readFileSync } from 'node:fs';
import { coachSchema, COACH_SYSTEM } from './coach';
import { planSchema } from './plan';
import { SYSTEM_PROMPT } from './prompt';

// The Edge Functions are pasted into the Supabase editor as one file each, so they carry their own copy
// of the schema and instructions. These tests fail if they ever drift apart (fix: npm run ai:sync).
const fns = [
  { name: 'plan-goal', schema: planSchema(), system: SYSTEM_PROMPT },
  { name: 'coach', schema: coachSchema(), system: COACH_SYSTEM },
];

describe.each(fns)('$name Edge Function', ({ name, schema, system }) => {
  const src = readFileSync(new URL(`../../supabase/functions/${name}/index.ts`, import.meta.url), 'utf8');
  it('uses the same JSON schema as the app', () => {
    const m = /\/\*SCHEMA\*\/([\s\S]*?)\/\*END\*\//.exec(src);
    expect(m).not.toBeNull();
    expect(JSON.parse(m![1]!)).toEqual(schema);
  });
  it('uses the same instructions as the app', () => {
    const m = /\/\*SYSTEM\*\/([\s\S]*?)\/\*END_SYSTEM\*\//.exec(src);
    expect(m).not.toBeNull();
    expect(JSON.parse(m![1]!)).toBe(system);
  });
  it('never contains a real API key', () => {
    expect(src).not.toMatch(/AIza[0-9A-Za-z_-]{20,}/);
  });
});
