import { expect, it } from 'vitest';
import type { GameState, Move } from './constants';
import { canRevive, createGame, revive, score, step } from './game';
import { replay } from './replay';

const moves: Move[] = [
  [0, -1],
  [30, 0],
  [60, 1],
  [100, 0],
];

function deathTick(seed: number): number {
  let s = createGame(seed);
  let m = 0;
  let dir: Move[1] = 0;
  while (!s.death) {
    if (m < moves.length && moves[m][0] === s.tick) dir = moves[m++][1];
    s = step(s, dir);
  }
  return s.tick;
}

it('ignores ticks and moves after death', () => {
  const t = deathTick(11);
  const atDeath = replay(11, t, moves);
  expect(atDeath.dead).toBe(true);
  expect(replay(11, t + 500, [...moves, [t + 10, -1], [t + 20, 1]])).toEqual(atDeath);
});

it('stops at the tick count when the player is still alive', () => {
  const t = deathTick(11);
  const early = replay(11, t - 30, moves);
  expect(early.dead).toBe(false);
  expect(early.score).toBeLessThan(replay(11, t, moves).score);
});

/** Holds `dir` from `s` until the player dies. */
function crash(s: GameState, dir: Move[1] = 0): GameState {
  while (!s.death) s = step(s, dir);
  return s;
}

it('replays a revive at the death it was used on, once', () => {
  let seed = 1;
  while (!canRevive(crash(createGame(seed)))) seed++; // a no-input run that earns its revive
  const first = crash(createGame(seed));
  const second = crash(revive(first));
  expect(replay(seed, second.tick, [], first.tick)).toEqual({ score: score(second), dead: true, revived: true });
  // Any other tick isn't a death to revive from: the run ends at its first death.
  expect(replay(seed, second.tick, [], first.tick - 1)).toEqual({ score: score(first), dead: true, revived: false });
});

it('ignores a revive before the run has earned it', () => {
  const early = crash(createGame(11), 1); // straight into the wall
  expect(canRevive(early)).toBe(false);
  expect(replay(11, early.tick + 100, [[0, 1]], early.tick)).toEqual({ score: score(early), dead: true, revived: false });
});
