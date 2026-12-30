import { expect, it } from 'vitest';
import { rngNext } from './rng';

it('matches the mulberry32 reference sequence for seed 1', () => {
  const a = rngNext(1);
  const b = rngNext(a.state);
  const c = rngNext(b.state);
  expect([a.value, b.value, c.value]).toEqual([0.6270739405881613, 0.002735721180215478, 0.5274470399599522]);
});

it('stays in [0, 1)', () => {
  let state = 42;
  for (let i = 0; i < 10_000; i++) {
    const r = rngNext(state);
    expect(r.value).toBeGreaterThanOrEqual(0);
    expect(r.value).toBeLessThan(1);
    state = r.state;
  }
});
