import { TICK_HZ, type Dir, type GameState, type Move } from '../../domain/constants';
import { createGame, revive, step } from '../../domain/game';

/**
 * One run as the client plays it. Mutable, held in a ref; the domain states inside stay immutable.
 * `prev`: the state one tick before `s`; frames are drawn between the two (`render`). Equal to `s` after a jump.
 * `revivedAt`: the tick of the death the player revived from, sent with the finish; null = not revived.
 */
export type Session = { seed: number; prev: GameState; s: GameState; moves: Move[]; lastDir: Dir; revivedAt: number | null };

export function newSession(seed: number): Session {
  const s = createGame(seed);
  return { seed, prev: s, s, moves: [], lastDir: 0, revivedAt: null };
}

/** Uses the run's one revive on the death it just had. The poo jumps to the tunnel's middle, so no frame draws it sliding there. */
export function reviveSession(x: Session): void {
  x.revivedAt = x.s.tick;
  x.s = revive(x.s);
  x.prev = x.s;
}

/** Records the move before stepping: a move [t, dir] applies to the step taken at tick t, as `replay` does. */
export function tickSession(x: Session, dir: Dir): void {
  if (dir !== x.lastDir) {
    x.moves.push([x.s.tick, dir]);
    x.lastDir = dir;
  }
  x.prev = x.s;
  x.s = step(x.s, dir);
}

export const DT = 1000 / TICK_HZ;
export const MAX_CATCHUP = 5;

/** Whole ticks due after `elapsedMs`. A stall longer than MAX_CATCHUP ticks drops the backlog instead of fast-forwarding. */
export function advance(acc: number, elapsedMs: number): { steps: number; acc: number } {
  const total = acc + elapsedMs;
  const steps = Math.floor(total / DT);
  if (steps > MAX_CATCHUP) return { steps: MAX_CATCHUP, acc: 0 };
  return { steps, acc: total - steps * DT };
}

/**
 * A phone held sideways: the game pauses and asks for portrait. Reads the screen, not the viewport: on some
 * phones an open keyboard makes the viewport wider than tall. A phone = touch and a short side ≤ 500px, so tablets play either way.
 */
let coarse: MediaQueryList | undefined;
export const isSideways = () =>
  (coarse ??= matchMedia('(pointer: coarse)')).matches &&
  Math.min(screen.width, screen.height) <= 500 &&
  screen.orientation.type.startsWith('landscape');

/** Calls `onChange` when the screen turns. Returns an unsubscribe function. */
export function onSidewaysChange(onChange: () => void): () => void {
  screen.orientation.addEventListener('change', onChange);
  return () => screen.orientation.removeEventListener('change', onChange);
}

/**
 * Fixed-step loop on requestAnimationFrame. `onTick` returns false to stop. `onFrame(alpha)` draws, `alpha` being
 * the part of a tick not yet stepped (1 once stopped). Pauses while hidden or sideways. Returns a stop function.
 */
export function runLoop(onTick: () => boolean, onFrame: (alpha: number) => void): () => void {
  let running = true;
  let raf = 0;
  let last = 0;
  let acc = 0;
  const frame = (now: number) => {
    const due = advance(acc, now - last);
    last = now;
    acc = due.acc;
    for (let i = 0; i < due.steps && running; i++) running = onTick();
    onFrame(running ? acc / DT : 1);
    if (running) raf = requestAnimationFrame(frame);
  };
  // Pause, or resume from now: time spent paused never becomes ticks.
  const sync = () => {
    cancelAnimationFrame(raf);
    if (document.hidden || isSideways() || !running) return;
    last = performance.now();
    acc = 0;
    raf = requestAnimationFrame(frame);
  };

  document.addEventListener('visibilitychange', sync);
  const offSideways = onSidewaysChange(sync);
  sync();
  return () => {
    running = false;
    cancelAnimationFrame(raf);
    document.removeEventListener('visibilitychange', sync);
    offSideways();
  };
}
