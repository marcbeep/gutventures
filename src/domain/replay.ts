import type { Dir, Move } from './constants';
import { canRevive, createGame, revive, score, step } from './game';

/**
 * Re-runs a run. A move [t, dir] applies to the step taken when s.tick === t.
 * `reviveAt` is the tick of the death the player revived from: applied once, and only if the run died
 * on that tick and had earned it (canRevive).
 */
export function replay(
  seed: number,
  ticks: number,
  moves: Move[],
  reviveAt?: number,
): { score: number; dead: boolean; revived: boolean } {
  let s = createGame(seed);
  let dir: Dir = 0;
  let m = 0;
  let revived = false;
  while (s.tick < ticks) {
    if (s.death) {
      if (revived || s.tick !== reviveAt || !canRevive(s)) break;
      s = revive(s);
      revived = true;
    }
    while (m < moves.length && moves[m][0] <= s.tick) dir = moves[m++][1];
    s = step(s, dir);
  }
  return { score: score(s), dead: s.death !== null, revived };
}
