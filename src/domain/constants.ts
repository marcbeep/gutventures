// World units, not pixels. y grows in the direction of travel.
export const TICK_HZ = 60;
export const MAX_TICKS = 36_000;
export const WORLD_W = 360;
export const VIEW_H = 640; // fixed 9:16 logical view, letterboxed
export const PLAYER_SCREEN_Y = 480; // player drawn 75% down the view
export const PLAYER_SIZE = 32; // drawn size of the poo
export const LATERAL_SPEED = 4; // units per tick
export const SEG_H = 16; // tunnel segment height
export const HIT_INSET = 5; // a 22-wide hitbox: the poo's tiers taper
export const HIT_HALF = PLAYER_SIZE / 2 - HIT_INSET;

export type Dir = -1 | 0 | 1;
export type Move = [tick: number, dir: Dir];
/** Tunnel slice covering [y, y + SEG_H). */
export type Segment = { y: number; left: number; right: number };
/** Axis-aligned box; (x, y) is the min corner. */
export type Obstacle = { x: number; y: number; w: number; h: number };
/** Food centred on (x, y). `look` in [0, 1) picks the web's sprite; the rules ignore it. */
export type Pickup = { x: number; y: number; junk: boolean; look: number };
export type Bite = 'whole' | 'junk';
export type Death = 'wall' | 'fold' | 'backed-up';
export type GameState = {
  tick: number;
  distance: number;
  x: number;
  death: Death | null;
  rng: number;
  segments: Segment[];
  obstacles: Obstacle[];
  pickups: Pickup[];
  bulk: number; // fibre meter, 0 … BULK_MAX
  bite: Bite | null; // eaten on the last tick
  ghost: number; // ticks left passing through walls and folds after a revive; 0 = solid
};
