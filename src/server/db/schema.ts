import { sql } from 'drizzle-orm';
import { boolean, char, index, integer, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import type { Move } from '../../domain/constants';

/**
 * Why a run looks cheated. Set at finish (see flags.ts), cleared by hand after review. A flagged run is missing from
 * the board for everyone but its player.
 * slow: the game ran over a minute behind the clock, so it was slowed down or paused between moves.
 * max: it survived all ten minutes, which takes a solved run.
 * inputs: it steered faster and more precisely than hands do.
 */
export type Flag = 'slow' | 'max' | 'inputs';

export const runs = pgTable(
  'runs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    playerId: uuid('player_id').notNull(), // from the signed cookie
    seed: integer('seed').notNull(),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull(), // seed issued
    begunAt: timestamp('begun_at', { withTimezone: true }), // play began; null = never, and the run can't finish
    finishedAt: timestamp('finished_at', { withTimezone: true }), // null = unfinished
    score: integer('score'), // null until verified
    revived: boolean('revived').notNull().default(false), // the replay used the run's one revive
    moves: jsonb('moves').$type<Move[]>(), // as replayed, kept for review; null on runs from before they were kept
    flag: text('flag').$type<Flag>(), // null = on the board
  },
  (t) => [
    index('runs_player_idx').on(t.playerId),
    index('runs_score_idx').on(t.score.desc()).where(sql`${t.finishedAt} is not null`),
  ],
);

/** Created the first time a player's country, chosen name or keyboard is known. */
export const players = pgTable('players', {
  id: uuid('id').primaryKey(), // player_id from the signed cookie
  country: char('country', { length: 2 }), // ISO 3166-1 alpha-2, from Cloudflare
  name: text('name'), // chosen display name, as typed
  nameKey: text('name_key').unique(), // lowercase name: one player per name, whatever the case
  keys: boolean('keys').notNull().default(false), // ever steered with a keyboard: a player is one browser
});
