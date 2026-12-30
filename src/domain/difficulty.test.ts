import { expect, it } from 'vitest';
import { difficulty } from './difficulty';

it('only gets harder with distance, then holds at the caps', () => {
  let prev = difficulty(0);
  for (let d = 100; d <= 40_000; d += 100) {
    const cur = difficulty(d);
    expect(cur.speed).toBeGreaterThanOrEqual(prev.speed);
    expect(cur.tunnelWidth).toBeLessThanOrEqual(prev.tunnelWidth);
    expect(cur.obstacleEvery).toBeLessThanOrEqual(prev.obstacleEvery);
    expect(cur.absorb).toBeGreaterThanOrEqual(prev.absorb);
    prev = cur;
  }
  expect(difficulty(40_000)).toEqual({ speed: 6, tunnelWidth: 128, obstacleEvery: 200, absorb: 0.22 });
});
