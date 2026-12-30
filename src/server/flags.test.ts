import { describe, expect, it } from 'vitest';
import { MAX_TICKS, type Dir, type Move } from '../domain/constants';
import { flagRun } from './flags';
import fixture from './fixtures/recorded-run.json';
import solved from './fixtures/solved-run.json';

const human = { ticks: fixture.ticks, dead: true, moves: fixture.moves as Move[] };
const onTime = { playedMs: 10_000, elapsedMs: 10_000 };

/** `switches` side changes, each side held `hold` ticks with `gap` ticks of no steering between. */
function steering(switches: number, hold: number, gap: number): Move[] {
  const moves: Move[] = [];
  let t = 0;
  for (let i = 0; i <= switches; i++) {
    moves.push([t, (i % 2 ? -1 : 1) as Dir], [t + hold, 0]);
    t += hold + gap;
  }
  return moves;
}

describe('flagRun', () => {
  it('passes a recorded human run', () => {
    expect(flagRun({ ...onTime, ...human })).toBeNull();
  });

  it('flags a game more than a minute behind the clock', () => {
    expect(flagRun({ playedMs: 10_000, elapsedMs: 70_000, ...human })).toBeNull();
    expect(flagRun({ playedMs: 10_000, elapsedMs: 70_001, ...human })).toBe('slow');
  });

  it('flags a run that survives all ten minutes', () => {
    expect(flagRun({ ...onTime, ticks: MAX_TICKS, dead: false, moves: solved.moves as Move[] })).toBe('max');
  });

  it('flags steering faster than hands: switching sides in 1–3 ticks, or not at all', () => {
    const run = (moves: Move[]) => flagRun({ ...onTime, ticks: MAX_TICKS, dead: true, moves });
    expect(run(steering(80, 6, 20))).toBeNull(); // a person: about a third of a second between sides
    expect(run(steering(80, 6, 2))).toBe('inputs'); // the console bot's gap
    expect(run(steering(80, 6, 0).filter(([, dir]) => dir !== 0))).toBe('inputs'); // straight from one side to the other
    expect(run(steering(80, 2, 8))).toBe('inputs'); // 2-tick taps
  });

  it('leaves a short burst of quick switches alone: two thumbs wiggling', () => {
    expect(flagRun({ ...onTime, ...human, moves: steering(40, 6, 2) })).toBeNull();
  });
});
