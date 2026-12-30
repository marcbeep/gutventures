import { describe, expect, it } from 'vitest';
import { LATERAL_SPEED, PLAYER_SIZE, SEG_H, WORLD_W } from './constants';
import { difficulty } from './difficulty';
import { FOOD_INSET, JUNK_SHARE } from './fibre';
import { createGame } from './game';
import { advanceWorld, AHEAD, BEHIND, extendWorld, OB_H, type World } from './world';

const SEEDS = Array.from({ length: 200 }, (_, i) => i + 1);
const worldOf = (seed: number): World => {
  const { segments, obstacles, pickups, rng } = createGame(seed);
  return { segments, obstacles, pickups, rng };
};
/** Rows as gap edges; a row is two blocks, left then right. */
const rows = ({ obstacles }: World) =>
  Array.from({ length: obstacles.length / 2 }, (_, i) => ({
    y: obstacles[2 * i].y,
    gapL: obstacles[2 * i].w,
    gapR: obstacles[2 * i + 1].x,
  }));
/** Lateral distance the player can cover while travelling dy, at the fastest speed on the way. */
const reach = (dy: number, y: number) => (LATERAL_SPEED * dy) / difficulty(y).speed;

describe('passability (seeds 1..200, first 5,000 units; physical bounds, no safety factor)', () => {
  const worlds = SEEDS.map((seed) => extendWorld(worldOf(seed), 5000));

  it('walls never move sideways faster than the player can', () => {
    for (const { segments } of worlds) {
      for (let k = 1; k < segments.length; k++) {
        const [a, b] = [segments[k - 1], segments[k]];
        const max = reach(SEG_H, b.y);
        expect(Math.abs(b.left - a.left)).toBeLessThanOrEqual(max);
        expect(Math.abs(b.right - a.right)).toBeLessThanOrEqual(max);
      }
    }
  });

  it('every row leaves a hole the player fits through, after the nearby walls', () => {
    for (const world of worlds) {
      for (const row of rows(world)) {
        const near = world.segments.filter(
          (s) => s.y + SEG_H > row.y - PLAYER_SIZE / 2 && s.y < row.y + OB_H + PLAYER_SIZE / 2,
        );
        const left = Math.max(row.gapL, ...near.map((s) => s.left));
        const right = Math.min(row.gapR, ...near.map((s) => s.right));
        expect(right - left).toBeGreaterThanOrEqual(PLAYER_SIZE);
      }
    }
  });

  it('each hole is reachable from the previous one (or the start)', () => {
    for (const world of worlds) {
      let prev = { g: WORLD_W / 2, y: 0 };
      for (const row of rows(world)) {
        const g = (row.gapL + row.gapR) / 2;
        expect(Math.abs(g - prev.g)).toBeLessThanOrEqual(reach(row.y - prev.y, row.y));
        prev = { g, y: row.y };
      }
    }
  });

  it('every food sits inside the tunnel, on a path from one hole to the next', () => {
    for (const world of worlds) {
      let prev = { g: WORLD_W / 2, y: 0 };
      for (const [i, row] of rows(world).entries()) {
        const p = world.pickups[i]; // one food per row, just before it
        const g = (row.gapL + row.gapR) / 2;
        const seg = world.segments.find((s) => s.y + SEG_H > p.y)!;
        expect(p.y).toBeGreaterThan(prev.y);
        expect(p.y).toBeLessThan(row.y);
        expect(p.x).toBeGreaterThanOrEqual(seg.left + FOOD_INSET);
        expect(p.x).toBeLessThanOrEqual(seg.right - FOOD_INSET);
        expect(Math.abs(p.x - prev.g)).toBeLessThanOrEqual(reach(p.y - prev.y, p.y));
        expect(Math.abs(g - p.x)).toBeLessThanOrEqual(reach(row.y - p.y, row.y));
        prev = { g, y: row.y };
      }
    }
  });

  it('mixes in junk at about JUNK_SHARE', () => {
    const foods = worlds.flatMap((w) => w.pickups);
    const junk = foods.filter((p) => p.junk).length / foods.length;
    expect(junk).toBeGreaterThan(JUNK_SHARE - 0.05);
    expect(junk).toBeLessThan(JUNK_SHARE + 0.05);
  });
});

it('generates the same world however often it is extended and pruned', () => {
  const whole = extendWorld(worldOf(7), 5000);
  let piecewise = worldOf(7);
  for (let d = 0; d + AHEAD < 5000; d += 37) piecewise = advanceWorld(piecewise, d);
  const lo = piecewise.segments[0].y;
  const hi = piecewise.segments[piecewise.segments.length - 1].y;
  expect(piecewise.segments).toEqual(whole.segments.filter((s) => s.y >= lo && s.y <= hi));
  expect(piecewise.obstacles).toEqual(whole.obstacles.filter((o) => o.y >= piecewise.obstacles[0].y && o.y <= hi));
  expect(piecewise.pickups).toEqual(whole.pickups.filter((p) => p.y >= piecewise.pickups[0].y && p.y <= hi));
});

it('keeps a contiguous, bounded window around the player', () => {
  let world = worldOf(3);
  let d = 0;
  for (let tick = 0; tick < 3000; tick++) {
    d += difficulty(d).speed;
    world = advanceWorld(world, d);
    const { segments, obstacles, pickups } = world;
    for (let k = 1; k < segments.length; k++) expect(segments[k].y).toBe(segments[k - 1].y + SEG_H);
    expect(segments[0].y).toBeLessThanOrEqual(d - BEHIND);
    expect(segments[segments.length - 1].y + SEG_H).toBeGreaterThanOrEqual(d + AHEAD);
    expect(segments.length).toBeLessThanOrEqual((AHEAD + BEHIND) / SEG_H + 2);
    expect(obstacles.length).toBeLessThanOrEqual(16);
    expect(pickups.length).toBeLessThanOrEqual(8);
  }
});
