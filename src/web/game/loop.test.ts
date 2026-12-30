import { afterEach, expect, it, vi } from 'vitest';
import type { Dir } from '../../domain/constants';
import { canRevive, score } from '../../domain/game';
import { replay } from '../../domain/replay';
import { advance, DT, MAX_CATCHUP, newSession, reviveSession, runLoop, tickSession } from './loop';

afterEach(() => vi.unstubAllGlobals());

/** Hold left, both (cancel), right, then let go until the crash. */
const scripted = (tick: number): Dir => (tick < 10 ? -1 : tick < 30 ? 0 : tick < 40 ? 1 : 0);

function playScripted(seed: number) {
  const x = newSession(seed);
  while (!x.s.death && x.s.tick < 5000) tickSession(x, scripted(x.s.tick));
  return x;
}

it('records moves that replay to the same result', () => {
  const x = playScripted(3);
  expect(x.s.death).not.toBeNull();
  expect(replay(x.seed, x.s.tick, x.moves)).toEqual({ score: score(x.s), dead: true, revived: false });
});

it('a revived session replays to the same result, steering after the revive included', () => {
  const x = playScripted(3);
  expect(canRevive(x.s)).toBe(true);
  reviveSession(x);
  const from = x.s.tick;
  while (!x.s.death && x.s.tick < 10_000) tickSession(x, x.s.tick < from + 15 ? -1 : 0);
  expect(x.s.death).not.toBeNull();
  expect(replay(x.seed, x.s.tick, x.moves, x.revivedAt ?? undefined)).toEqual({
    score: score(x.s),
    dead: true,
    revived: true,
  });
});

it('records only direction changes, in tick order', () => {
  const { moves } = playScripted(3);
  expect(moves).toEqual([
    [0, -1],
    [10, 0],
    [30, 1],
    [40, 0],
  ]);
});

it('advance carries the remainder of a partial tick', () => {
  const r = advance(0, DT * 1.5);
  expect(r.steps).toBe(1);
  expect(r.acc).toBeCloseTo(DT / 2);
});

it('advance drops the backlog after a stall instead of fast-forwarding', () => {
  expect(advance(0, 2000)).toEqual({ steps: MAX_CATCHUP, acc: 0 });
});

it('a revive draws the poo where it lands, never sliding there from where it died', () => {
  const x = playScripted(3);
  reviveSession(x);
  expect(x.prev).toBe(x.s);
});

/** Runs runLoop against a fake display refreshing at `hz`; returns the drawn position (in ticks) of each frame. */
function drawnPositions(hz: number, frames: number): number[] {
  const queue: FrameRequestCallback[] = [];
  const listeners = { addEventListener() {}, removeEventListener() {} };
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => queue.push(cb));
  vi.stubGlobal('cancelAnimationFrame', () => {});
  vi.stubGlobal('matchMedia', () => ({ matches: false, ...listeners }));
  vi.stubGlobal('document', { hidden: false, ...listeners });
  vi.stubGlobal('screen', { width: 1920, height: 1080, orientation: { type: 'landscape-primary', ...listeners } });
  vi.stubGlobal('performance', { now: () => 0 });
  let ticks = 0;
  const drawn: number[] = [];
  const stop = runLoop(
    () => ++ticks > 0,
    (alpha) => drawn.push(ticks - 1 + alpha), // between the previous tick's state and the latest one
  );
  for (let k = 1; k <= frames; k++) queue.shift()?.((k * 1000) / hz);
  stop();
  return drawn;
}

it('scrolls evenly on a 90 Hz screen, though ticks land on only two frames in three', () => {
  const drawn = drawnPositions(90, 90);
  for (let k = 1; k < drawn.length; k++) expect(drawn[k] - drawn[k - 1]).toBeCloseTo(60 / 90, 9);
});
