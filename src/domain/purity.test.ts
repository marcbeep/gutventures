import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

// Node replays what Safari played, so src/domain may only use operations IEEE 754 defines exactly.
// Math.sin and friends differ between engines.
const dir = import.meta.dirname;
const sources = readdirSync(dir)
  .filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'))
  .map((f) => ({ f, src: readFileSync(join(dir, f), 'utf8') }));

it('uses no engine-dependent maths, randomness or clock', () => {
  const banned = /\bMath\.(?!floor\b|min\b|max\b|abs\b|imul\b)\w+|\bDate\b|\bperformance\./g;
  const found = sources.flatMap(({ f, src }) => [...src.matchAll(banned)].map((m) => `${f}: ${m[0]}`));
  expect(found).toEqual([]);
});

it('imports only its own modules and zod', () => {
  const found = sources.flatMap(({ f, src }) =>
    [...src.matchAll(/from '([^']+)'/g)]
      .map((m) => m[1])
      .filter((from) => !from.startsWith('./') && from !== 'zod')
      .map((from) => `${f}: ${from}`),
  );
  expect(found).toEqual([]);
});
