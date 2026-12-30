import type { Standing } from './api';

/**
 * The leaderboard's divisions, best first. Each is about twice the one above, so every race stays small.
 * Everyone starts in the last.
 */
export const TIERS = [
  { name: 'Top 10', size: 10 },
  { name: 'Gold', size: 20 },
  { name: 'Silver', size: 40 },
  { name: 'Bronze', size: 80 },
  { name: 'Rookies', size: Infinity },
] as const;

/** Where a board rank falls: its tier (index into TIERS), the tier's first board rank, and the place within it. */
export function tierOf(rank: number): { tier: number; first: number; place: number } {
  let tier = 0;
  let first = 1;
  while (rank >= first + TIERS[tier].size) {
    first += TIERS[tier].size;
    tier++;
  }
  return { tier, first, place: rank - first + 1 };
}

/** Tiers climbed in the last 24 hours (negative: fell), from a board rank and the places it moved (`moved`). */
export function tiersMoved(rank: number, moved: number | null): number {
  return moved ? tierOf(rank + moved).tier - tierOf(rank).tier : 0;
}

/**
 * Where board rank `rank` stands on `board` (best first, ties already ordered), having moved `moved` in 24 hours.
 * `nameOf` runs only for the rivals returned, so callers can derive names lazily.
 */
export function standingAt<T extends { score: number }>(
  board: readonly T[],
  rank: number,
  moved: number | null,
  nameOf: (row: T) => string,
): Standing {
  const i = rank - 1;
  const { tier, first } = tierOf(rank);
  const above = board[i - 1];
  let places = 0;
  if (above) while (board[i - 1 - places]?.score === above.score) places++;
  const goal = tier > 0 ? board[first - 2] : undefined;
  return {
    rank,
    best: board[i].score,
    above: above ? { name: nameOf(above), score: above.score, places } : null,
    tierGoal: goal ? { name: nameOf(goal), score: goal.score } : null,
    moved,
  };
}
