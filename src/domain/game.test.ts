import { expect, it } from 'vitest';
import { HIT_HALF, WORLD_W, type Dir, type GameState, type Move, type Pickup } from './constants';
import { difficulty } from './difficulty';
import { BULK_MAX, FIBRE_GAIN, JUNK_COST, PICKUP_R } from './fibre';
import { createGame, GHOST_TICKS, revive, score, step } from './game';
import { replay } from './replay';
import { rngNext } from './rng';

/** Random hold-a-direction schedule: each direction held for 5–40 ticks. */
function schedule(seed: number, length: number): Dir[] {
  const dirs: Dir[] = [];
  let state = seed;
  while (dirs.length < length) {
    const a = rngNext(state);
    const b = rngNext(a.state);
    state = b.state;
    const dir = (Math.floor(a.value * 3) - 1) as Dir;
    for (let i = 5 + Math.floor(b.value * 36); i > 0; i--) dirs.push(dir);
  }
  return dirs;
}

/** Plays like the web loop will: record a move on direction change, before calling step. */
function play(seed: number, dirs: Dir[]) {
  let s = createGame(seed);
  const moves: Move[] = [];
  let last: Dir = 0;
  while (!s.death && s.tick < dirs.length) {
    const dir = dirs[s.tick];
    if (dir !== last) {
      moves.push([s.tick, dir]);
      last = dir;
    }
    s = step(s, dir);
  }
  return { s, moves };
}

function deepFreeze(s: GameState): GameState {
  for (const seg of s.segments) Object.freeze(seg);
  for (const o of s.obstacles) Object.freeze(o);
  for (const p of s.pickups) Object.freeze(p);
  Object.freeze(s.segments);
  Object.freeze(s.obstacles);
  Object.freeze(s.pickups);
  return Object.freeze(s);
}

it('replay reproduces a live game exactly', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const { s, moves } = play(seed, schedule(seed, 3000));
    expect(replay(seed, s.tick, moves)).toEqual({ score: score(s), dead: s.death !== null, revived: false });
    expect(replay(seed, s.tick, moves)).toEqual(replay(seed, s.tick, moves));
  }
});

it('with no input, the player crashes within 1,800 ticks (30 s)', () => {
  for (let seed = 1; seed <= 200; seed++) expect(replay(seed, 1800, []).dead).toBe(true);
});

it('never mutates its input', () => {
  let s = deepFreeze(createGame(5));
  const dirs = schedule(5, 600);
  for (let i = 0; i < dirs.length && !s.death; i++) s = deepFreeze(step(s, dirs[i]));
  expect(s.tick).toBeGreaterThan(0);
});

it('stays dead once dead', () => {
  const { s } = play(9, Array<Dir>(5000).fill(1));
  expect(s.death).toBe('wall');
  for (const dir of [-1, 0, 1] as const) expect(step(s, dir)).toBe(s);
});

it('a revive puts the player back mid-tunnel, passing through walls and folds for GHOST_TICKS', () => {
  const { s: dead } = play(9, Array<Dir>(5000).fill(1)); // steered into the right wall, still on the straight
  let s = revive(dead);
  expect(s).toMatchObject({ death: null, x: WORLD_W / 2, ghost: GHOST_TICKS, tick: dead.tick, distance: dead.distance });
  // Still holding right: through the wall and off the world, untouched while a ghost...
  for (let i = 0; i < GHOST_TICKS; i++) s = step(s, 1);
  expect(s).toMatchObject({ death: null, ghost: 0 });
  // ...and solid again on the next tick.
  expect(step(s, 1).death).toBe('wall');
});

it('a revive tops fibre up to half, never down', () => {
  const { s: dead } = play(9, Array<Dir>(5000).fill(1));
  expect(revive({ ...dead, bulk: -2 }).bulk).toBe(BULK_MAX / 2);
  expect(revive({ ...dead, bulk: 80 }).bulk).toBe(80);
});

/** Food right where the player will be after the next step. */
const onNextStep = (s: GameState, junk: boolean): Pickup => ({
  x: s.x,
  y: s.distance + difficulty(s.distance).speed,
  junk,
  look: 0,
});

it('whole food adds fibre, up to full', () => {
  const s0 = createGame(1);
  const food = onNextStep(s0, false);
  const s1 = step({ ...s0, bulk: 50, pickups: [food] }, 0);
  expect(s1.bulk).toBeCloseTo(50 - difficulty(0).absorb + FIBRE_GAIN);
  expect(s1.bite).toBe('whole');
  expect(s1.pickups).not.toContainEqual(food);

  const s2 = step({ ...s1, bulk: 90, pickups: [onNextStep(s1, false)] }, 0);
  expect(s2.bulk).toBe(BULK_MAX);
  expect(step(s2, 0).bite).toBeNull();
});

it('junk takes fibre and is reported as junk, even beside whole food', () => {
  const s0 = createGame(1);
  const s1 = step({ ...s0, bulk: 50, pickups: [onNextStep(s0, true)] }, 0);
  expect(s1.bulk).toBeCloseTo(50 - difficulty(0).absorb - JUNK_COST);
  expect(s1.bite).toBe('junk');

  const both = step({ ...s0, bulk: 50, pickups: [onNextStep(s0, false), onNextStep(s0, true)] }, 0);
  expect(both.bite).toBe('junk');
});

it('leaves food just out of reach', () => {
  const s0 = createGame(1);
  const p = { ...onNextStep(s0, true), x: s0.x + HIT_HALF + PICKUP_R };
  const s1 = step({ ...s0, pickups: [p] }, 0);
  expect(s1.pickups).toContainEqual(p);
  expect(s1.bite).toBeNull();
});

it('an empty gut ends the run as backed up, junk included', () => {
  expect(step({ ...createGame(1), bulk: difficulty(0).absorb / 2 }, 0).death).toBe('backed-up');
  const s0 = createGame(1);
  expect(step({ ...s0, bulk: JUNK_COST, pickups: [onNextStep(s0, true)] }, 0).death).toBe('backed-up');
});
