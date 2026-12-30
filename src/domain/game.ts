import { HIT_HALF, LATERAL_SPEED, SEG_H, WORLD_W, type Death, type Dir, type GameState, type Segment } from './constants';
import { difficulty } from './difficulty';
import { BULK_MAX, digest } from './fibre';
import { advanceWorld, BEHIND, STRAIGHT_UNTIL, type World } from './world';

/** Ticks a revived player passes through walls and folds (2 s): time to find the tunnel again. */
export const GHOST_TICKS = 120;
/** The score a run must reach before a death offers its one revive. */
const REVIVE_MIN_SCORE = 150;

export function createGame(seed: number): GameState {
  const segments: Segment[] = [];
  for (let y = Math.floor(-BEHIND / SEG_H) * SEG_H; y < STRAIGHT_UNTIL; y += SEG_H) {
    const w = difficulty(y).tunnelWidth;
    segments.push({ y, left: WORLD_W / 2 - w / 2, right: WORLD_W / 2 + w / 2 });
  }
  const world = advanceWorld({ segments, obstacles: [], pickups: [], rng: seed | 0 }, 0);
  return { tick: 0, distance: 0, x: WORLD_W / 2, death: null, bulk: BULK_MAX, bite: null, ghost: 0, ...world };
}

/** Advances one tick. Pure: never mutates `s`; a finished state is returned as is. */
export function step(s: GameState, dir: Dir): GameState {
  if (s.death) return s;
  const x = s.x + dir * LATERAL_SPEED;
  const { speed, absorb } = difficulty(s.distance);
  const distance = s.distance + speed;
  const world = advanceWorld(s, distance);
  const gut = digest(s.bulk, world.pickups, x, distance, absorb);
  // A crash on the same tick the meter empties counts as the crash. A ghost can't crash, but can still starve.
  const crash = s.ghost > 0 ? null : hits(world, x, distance);
  const death = crash ?? (gut.bulk <= 0 ? 'backed-up' : null);
  return {
    tick: s.tick + 1,
    distance,
    x,
    death,
    rng: world.rng,
    segments: world.segments,
    obstacles: world.obstacles,
    ghost: Math.max(0, s.ghost - 1),
    ...gut,
  };
}

export function score(s: GameState): number {
  return Math.floor(s.distance / 10);
}

/** Whether this death has earned a revive. One per run: the caller tracks whether it was used. */
export function canRevive(s: GameState): boolean {
  return s.death !== null && score(s) >= REVIVE_MIN_SCORE;
}

/**
 * The second chance: back in the middle of the tunnel, with at least half a gut of fibre,
 * passing through walls and folds for GHOST_TICKS. The world and the clock carry on unchanged.
 */
export function revive(s: GameState): GameState {
  const seg = s.segments.find((g) => g.y + SEG_H > s.distance) ?? s.segments[s.segments.length - 1];
  return {
    ...s,
    x: (seg.left + seg.right) / 2,
    death: null,
    bulk: Math.max(s.bulk, BULK_MAX / 2),
    bite: null,
    ghost: GHOST_TICKS,
  };
}

/** Player box centred on (x, distance) against walls (step-wise per segment) and fold rows. */
function hits({ segments, obstacles }: World, x: number, d: number): Death | null {
  const h = HIT_HALF;
  for (const seg of segments) {
    if (seg.y >= d + h) break;
    if (seg.y + SEG_H > d - h && (x - h < seg.left || x + h > seg.right)) return 'wall';
  }
  for (const o of obstacles) {
    if (o.y >= d + h) break;
    if (x - h < o.x + o.w && x + h > o.x && d - h < o.y + o.h && d + h > o.y) return 'fold';
  }
  return null;
}
