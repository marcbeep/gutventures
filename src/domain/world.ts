import {
  LATERAL_SPEED,
  PLAYER_SCREEN_Y,
  SEG_H,
  VIEW_H,
  WORLD_W,
  type GameState,
  type Obstacle,
  type Segment,
} from './constants';
import { difficulty } from './difficulty';
import { PICKUP_R, placePickup } from './fibre';
import { rngNext } from './rng';

const SAFETY = 0.5; // generator uses half of what the player can physically reach
const WALL_MIN = 16; // minimum wall thickness at the world edge
const GEN_MARGIN = 128; // covers the extra world a tall screen shows above and below the 640-unit view
export const OB_H = 16;
export const STRAIGHT_UNTIL = 320;
const FIRST_ROW_Y = 640;
/** World kept around the player: everything visible plus a margin. */
export const AHEAD = PLAYER_SCREEN_Y + GEN_MARGIN;
export const BEHIND = VIEW_H - PLAYER_SCREEN_Y + GEN_MARGIN;

export type World = Pick<GameState, 'segments' | 'obstacles' | 'pickups' | 'rng'>;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * Generator cursor, derived from the array tails rather than stored, so the world
 * depends only on the seed, never on how often extendWorld or pruneWorld ran.
 */
function cursor(segments: Segment[], obstacles: Obstacle[]) {
  const last = segments[segments.length - 1];
  const c = (last.left + last.right) / 2;
  const before = segments[segments.length - 2];
  const v = c - (before.left + before.right) / 2;
  const n = obstacles.length;
  if (n === 0) return { last, c, v, gPrev: WORLD_W / 2, yPrev: 0, nextRowY: FIRST_ROW_Y };
  const row = obstacles[n - 1]; // right block of the last row
  return {
    last,
    c,
    v,
    gPrev: (obstacles[n - 2].w + row.x) / 2,
    yPrev: row.y,
    nextRowY: row.y + difficulty(row.y).obstacleEvery,
  };
}

/** Appends segments (and obstacle rows, each with a food before it) until the tunnel reaches `toY`. */
export function extendWorld(world: World, toY: number): World {
  let { segments, obstacles, pickups, rng } = world;
  if (segments[segments.length - 1].y + SEG_H >= toY) return { segments, obstacles, pickups, rng };
  segments = segments.slice();
  obstacles = obstacles.slice();
  pickups = pickups.slice();

  for (let cur = cursor(segments, obstacles); cur.last.y + SEG_H < toY; cur = cursor(segments, obstacles)) {
    const y = cur.last.y + SEG_H;
    const { speed, tunnelWidth: w } = difficulty(y);
    const d = (SAFETY * LATERAL_SPEED * SEG_H) / speed; // max centre drift per segment

    const r1 = rngNext(rng);
    rng = r1.state;
    const v = clamp(cur.v + ((2 * r1.value - 1) * d) / 4, -d, d); // smooth curves
    const c = clamp(cur.c + v, w / 2 + WALL_MIN, WORLD_W - w / 2 - WALL_MIN);
    const seg = { y, left: c - w / 2, right: c + w / 2 };
    segments.push(seg);

    if (y < cur.nextRowY) continue;
    // A row is a fold with one hole: two blocks reaching the world edges.
    const gw = w / 2;
    const lo = seg.left + gw / 2;
    const hi = seg.right - gw / 2;
    const reach = (SAFETY * LATERAL_SPEED * (y - cur.yPrev)) / speed;
    const r2 = rngNext(rng);
    rng = r2.state;
    const g = clamp(clamp(lo + r2.value * (hi - lo), cur.gPrev - reach, cur.gPrev + reach), lo, hi);
    obstacles.push(
      { x: 0, y, w: g - gw / 2, h: OB_H },
      { x: g + gw / 2, y, w: WORLD_W - g - gw / 2, h: OB_H },
    );
    // Food halfway between the holes, at most half the reach off the line between them. The player can
    // physically cover `reach` in half the gap (SAFETY), so the food and the next hole stay reachable.
    const p = placePickup(rng, segments, (cur.gPrev + g) / 2, (cur.yPrev + y) / 2, reach / 2);
    rng = p.rng;
    pickups.push(p.pickup);
  }
  return { segments, obstacles, pickups, rng };
}

/** Drops segments, rows and food entirely below `fromY`. Always keeps the last row: the cursor reads it. */
function pruneWorld(world: World, fromY: number): World {
  const { segments, obstacles, pickups, rng } = world;
  const si = segments.findIndex((s) => s.y + SEG_H >= fromY);
  const found = obstacles.findIndex((o) => o.y + o.h >= fromY);
  const oi = Math.min(found === -1 ? obstacles.length : found, Math.max(0, obstacles.length - 2));
  const pFound = pickups.findIndex((p) => p.y + PICKUP_R >= fromY);
  const pi = pFound === -1 ? pickups.length : pFound;
  return {
    segments: si > 0 ? segments.slice(si) : segments,
    obstacles: oi > 0 ? obstacles.slice(oi) : obstacles,
    pickups: pi > 0 ? pickups.slice(pi) : pickups,
    rng,
  };
}

/** The world a player at `distance` needs: generated ahead, pruned behind. */
export function advanceWorld(world: World, distance: number): World {
  return pruneWorld(extendWorld(world, distance + AHEAD), distance - BEHIND);
}
