/**
 * Copy the AI instructions and JSON shapes from the app (core/ai) into the Edge Function files,
 * which must stay single self-contained files for the Supabase editor.
 *   npm run ai:sync
 * The test core/ai/function-schema.test.ts fails until this has been run after a change.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { COACH_SYSTEM, coachSchema, planSchema, SYSTEM_PROMPT } from '../core/ai';

function sync(name: string, schema: unknown, system: string) {
  const file = new URL(`../supabase/functions/${name}/index.ts`, import.meta.url);
  let src = readFileSync(file, 'utf8');
  const put = (start: string, end: string, value: unknown) => {
    const re = new RegExp(`(/\\*${start}\\*/)[\\s\\S]*?(/\\*${end}\\*/)`);
    if (!re.test(src)) throw new Error(`${name}: markers /*${start}*/ … /*${end}*/ not found`);
    src = src.replace(re, (_m, a: string, b: string) => `${a} ${JSON.stringify(value)} ${b}`);
  };
  put('SCHEMA', 'END', schema);
  put('SYSTEM', 'END_SYSTEM', system);
  writeFileSync(file, src);
  console.log(`${name}/index.ts updated from core/ai.`);
}

sync('plan-goal', planSchema(), SYSTEM_PROMPT);
sync('coach', coachSchema(), COACH_SYSTEM);
console.log('Re-deploy the changed functions in Supabase (Edge Functions → <name> → paste → Deploy).');
