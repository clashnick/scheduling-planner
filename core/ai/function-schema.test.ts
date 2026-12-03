import { readFileSync } from 'node:fs';
import { planSchema } from './plan';
import { SYSTEM_PROMPT } from './prompt';

// The Edge Function is pasted into the Supabase editor as one file, so it carries its own copy of
// the schema. This test fails if the two ever drift apart.
describe('plan-goal Edge Function', () => {
  const src = readFileSync(new URL('../../supabase/functions/plan-goal/index.ts', import.meta.url), 'utf8');
  it('uses the same JSON schema as the app', () => {
    const m = /\/\*SCHEMA\*\/([\s\S]*?)\/\*END\*\//.exec(src);
    expect(m).not.toBeNull();
    expect(JSON.parse(m![1]!)).toEqual(planSchema());
  });
  it('uses the same instructions as the app', () => {
    const m = /\/\*SYSTEM\*\/([\s\S]*?)\/\*END_SYSTEM\*\//.exec(src);
    expect(m).not.toBeNull();
    expect(JSON.parse(m![1]!)).toBe(SYSTEM_PROMPT);
  });
  it('never contains a real API key', () => {
    expect(src).not.toMatch(/AIza[0-9A-Za-z_-]{20,}/);
  });
});
