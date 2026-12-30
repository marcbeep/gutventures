import { z } from 'zod';
import { MAX_TICKS } from './constants';
import { NAME_PATTERN } from './name';

/** A finished run as the client recorded it. See PRD "Validation for finish". */
export const FinishBody = z
  .object({
    ticks: z.int().min(1).max(MAX_TICKS),
    moves: z.array(z.tuple([z.int().min(0), z.literal([-1, 0, 1])])).max(MAX_TICKS),
    revive: z.int().min(1).optional(), // tick of the death the player revived from
    keys: z.boolean().optional(), // steered with a keyboard; optional so a tab open across a deploy still saves
  })
  .refine(
    ({ ticks, moves }) =>
      moves.every(([t, dir], i) => t < ticks && (i === 0 || (t > moves[i - 1][0] && dir !== moves[i - 1][1]))),
    { message: 'moves must be direction changes in strictly increasing tick order, each before `ticks`' },
  )
  .refine(({ ticks, revive }) => revive === undefined || revive < ticks, {
    message: '`revive` must be before `ticks`: the run carries on after it',
  });
export type FinishBody = z.infer<typeof FinishBody>;

const Rival = z.object({ name: z.string(), score: z.int() });

/** Places climbed in the last 24 hours (negative: fell); null when not ranked 24 hours ago. */
const Moved = z.int().nullable();

/**
 * A ranked player's place and what's next to beat. `above`: the player just ahead (null at #1), with `places`, how many
 * players beating its score passes (they're tied on it). `tierGoal`: the last player in the tier above (null in the
 * top 10). `moved`: as on the leaderboard, so a drop out of a tier can be won back.
 */
export const Standing = z.object({
  rank: z.int(),
  best: z.int(),
  above: Rival.extend({ places: z.int().min(1) }).nullable(),
  tierGoal: Rival.nullable(),
  moved: Moved,
});
export type Standing = z.infer<typeof Standing>;

/**
 * `recentRuns`: runs other players finished in the last 15 minutes. `players`: ranked players.
 * `standing`: null before a first finished run.
 */
export const StartRunRes = z.object({
  runId: z.uuid(),
  seed: z.int().min(0),
  recentRuns: z.int(),
  players: z.int(),
  standing: Standing.nullable(),
});
export type StartRunRes = z.infer<typeof StartRunRes>;

/**
 * The standing after the run. `players`: ranked players, so a rank reads as "#3 of 120". `was`: rank before it.
 * `newBest`: the run beat the player's previous best (equalling it doesn't count).
 */
export const FinishRes = Standing.extend({
  score: z.int(),
  players: z.int(),
  was: z.int().nullable(),
  newBest: z.boolean(),
});
export type FinishRes = z.infer<typeof FinishRes>;

/** `country`: ISO 3166-1 alpha-2 (e.g. "GB"), null while unknown. */
const Country = z.string().length(2).nullable();

export const LeaderboardRes = z.object({
  // Every ranked player, best first.
  board: z.array(
    z.object({
      rank: z.int(),
      name: z.string(),
      avatarUrl: z.url(),
      score: z.int(),
      country: Country,
      setAgo: z.int().nullable(), // seconds since the score was set; null after an hour
      moved: Moved,
      active: z.boolean(), // another player who finished a run in the last 15 minutes; never you
      keys: z.boolean(), // has ever steered with a keyboard, which beats touch
    }),
  ),
  me: z.object({ rank: z.int(), name: z.string(), best: z.int(), country: Country, moved: Moved }).nullable(),
  players: z.int(),
  countries: z.int(), // distinct known countries among ranked players; 0 while none is known
  recentRuns: z.int(),
});
export type LeaderboardRes = z.infer<typeof LeaderboardRes>;

export const NameBody = z.object({ name: z.string().regex(new RegExp(`^${NAME_PATTERN}$`)) });
export type NameBody = z.infer<typeof NameBody>;
