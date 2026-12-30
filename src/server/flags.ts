import { MAX_TICKS, type Move } from '../domain/constants';
import type { Flag } from './db/schema';

/** How far the game may fall behind the clock before its run is flagged: the revive offer, a quick look at another app. */
const PAUSE_SLACK_MS = 60_000;

/**
 * Input no person makes, as shares of a run's holds and side switches. Set above every human run on record
 * (Dec 2026, runs with MIN_SWITCHES: at most 2%, 12% and 27%) and below every bot run seen so far.
 */
const SHORT_HOLDS = 0.15; // holds under 3 ticks (50 ms)
const DIRECT_SWITCHES = 0.25; // left to right (or back) with no tick between
const QUICK_SWITCHES = 0.4; // a gap of 1–3 ticks between sides; people take about 20
/** Fewer switches are too few to judge: a short burst of two-thumb wiggling looks quick too. */
const MIN_SWITCHES = 60;

/** Whether the moves look scripted: steering faster and more precisely than hands do. */
function scripted(moves: Move[]): boolean {
  let holds = 0;
  let short = 0;
  let switches = 0;
  let direct = 0;
  let quick = 0;
  // The last move is held until the run ends, so it has no length.
  for (let i = 0; i + 1 < moves.length; i++) {
    const [t, dir] = moves[i];
    if (dir === 0) continue;
    holds++;
    if (moves[i + 1][0] - t < 3) short++;
    if (moves[i + 1][1] === -dir) {
      switches++;
      direct++;
    } else if (i + 2 < moves.length && moves[i + 2][1] === -dir) {
      switches++;
      if (moves[i + 2][0] - moves[i + 1][0] <= 3) quick++;
    }
  }
  if (switches < MIN_SWITCHES) return false;
  return short / holds > SHORT_HOLDS || direct / switches > DIRECT_SWITCHES || quick / switches > QUICK_SWITCHES;
}

/**
 * Why a finished run looks cheated, or null. `playedMs` is its length in game time,
 * `elapsedMs` the wall time since play began.
 */
export function flagRun(run: { playedMs: number; elapsedMs: number; ticks: number; dead: boolean; moves: Move[] }): Flag | null {
  if (run.elapsedMs - run.playedMs > PAUSE_SLACK_MS) return 'slow';
  if (!run.dead && run.ticks === MAX_TICKS) return 'max';
  return scripted(run.moves) ? 'inputs' : null;
}
