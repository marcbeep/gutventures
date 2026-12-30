import { HIT_HALF, SEG_H, type Bite, type GameState, type Pickup, type Segment } from './constants';
import { rngNext } from './rng';

export const BULK_MAX = 100; // a full gut; runs start full
export const FIBRE_GAIN = 25;
export const JUNK_COST = 25;
export const JUNK_SHARE = 0.3; // fraction of food that is junk
export const PICKUP_R = 10; // half-size of a food's touch box
/** A food's centre stays this far inside the walls: the player can eat it head-on, and the 30-unit sprite clears them. */
export const FOOD_INSET = 16;

/** One food at height `y`, up to `spread` either side of `cx`, kept inside the tunnel. */
export function placePickup(
  rng: number,
  segments: Segment[],
  cx: number,
  y: number,
  spread: number,
): { pickup: Pickup; rng: number } {
  const offset = rngNext(rng);
  const junk = rngNext(offset.state);
  const look = rngNext(junk.state);
  const seg = segments.find((s) => s.y + SEG_H > y) ?? segments[segments.length - 1];
  const x = Math.min(seg.right - FOOD_INSET, Math.max(seg.left + FOOD_INSET, cx + (2 * offset.value - 1) * spread));
  return { pickup: { x, y, junk: junk.value < JUNK_SHARE, look: look.value }, rng: look.state };
}

/**
 * One tick of fibre: the colon absorbs `absorb`, and the player at (x, distance) eats every food it touches.
 * `bite` reports this tick's eating; junk wins a tie, because the mistake is what the player must see.
 */
export function digest(
  bulk: number,
  pickups: Pickup[],
  x: number,
  distance: number,
  absorb: number,
): Pick<GameState, 'bulk' | 'bite' | 'pickups'> {
  const touch = HIT_HALF + PICKUP_R;
  const eaten = pickups.filter((p) => Math.abs(p.x - x) < touch && Math.abs(p.y - distance) < touch);
  if (eaten.length === 0) return { bulk: bulk - absorb, bite: null, pickups };
  let next = bulk - absorb;
  let bite: Bite = 'whole';
  for (const p of eaten) {
    next += p.junk ? -JUNK_COST : FIBRE_GAIN;
    if (p.junk) bite = 'junk';
  }
  return { bulk: Math.min(BULK_MAX, next), bite, pickups: pickups.filter((p) => !eaten.includes(p)) };
}
