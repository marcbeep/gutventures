import { and, asc, count, countDistinct, desc, eq, gt, isNotNull, isNull, lt, lte, ne, or } from 'drizzle-orm';
import { DrizzleQueryError } from 'drizzle-orm/errors';
import type { Db } from './client';
import { players, runs } from './schema';

/**
 * Runs `viewer` sees: everyone's unflagged runs, and all of their own. A flagged run looks normal to its player,
 * and is missing for everyone else: from the board, the counts and the movement.
 */
const visibleTo = (viewer: string | null) =>
  viewer ? or(isNull(runs.flag), eq(runs.playerId, viewer)) : isNull(runs.flag);

/** Each player's best finished run that `viewer` sees, as of `asOf` when given; ties within a player keep the earliest. */
function bestPerPlayer(db: Db, viewer: string | null, asOf?: Date) {
  return db.$with('best').as(
    db
      .selectDistinctOn([runs.playerId], { playerId: runs.playerId, score: runs.score, finishedAt: runs.finishedAt })
      .from(runs)
      .where(and(asOf ? lte(runs.finishedAt, asOf) : isNotNull(runs.finishedAt), visibleTo(viewer)))
      .orderBy(runs.playerId, desc(runs.score), asc(runs.finishedAt)),
  );
}

/**
 * A player's best score and global rank: 1 + players with a better best
 * (higher score, or the same score reached earlier), as the player sees the board. Null before their first finished run.
 */
export async function bestAndRank(db: Db, playerId: string): Promise<{ best: number; rank: number } | null> {
  const best = bestPerPlayer(db, playerId);
  const [mine] = await db.with(best).select().from(best).where(eq(best.playerId, playerId));
  // score and finishedAt are written together, so a finished run always has a score.
  if (!mine || mine.score === null || mine.finishedAt === null) return null;
  const [{ ahead }] = await db
    .with(best)
    .select({ ahead: count() })
    .from(best)
    .where(or(gt(best.score, mine.score), and(eq(best.score, mine.score), lt(best.finishedAt, mine.finishedAt))));
  return { best: mine.score, rank: ahead + 1 };
}

/** Distinct known countries among those players: the "across N countries". */
export async function countryCount(db: Db, viewer: string | null): Promise<number> {
  const [{ n }] = await db
    .select({ n: countDistinct(players.country) })
    .from(runs)
    .innerJoin(players, eq(players.id, runs.playerId))
    .where(and(isNotNull(runs.finishedAt), visibleTo(viewer)));
  return n;
}

/**
 * A ranked player. `country` is null until the player has visited with a known country; `name` until they choose one;
 * `keys` while they have no players row.
 */
export type RankedPlayer = {
  playerId: string;
  score: number;
  finishedAt: Date;
  country: string | null;
  name: string | null;
  keys: boolean | null;
};

/** Every ranked player by best score; ties go to whoever reached it first. Row index + 1 is the rank. */
export async function rankedPlayers(db: Db, viewer: string | null): Promise<RankedPlayer[]> {
  const best = bestPerPlayer(db, viewer);
  const rows = await db
    .with(best)
    .select({
      playerId: best.playerId,
      score: best.score,
      finishedAt: best.finishedAt,
      country: players.country,
      name: players.name,
      keys: players.keys,
    })
    .from(best)
    .leftJoin(players, eq(players.id, best.playerId))
    .orderBy(desc(best.score), asc(best.finishedAt));
  // Finished runs always have both (see bestAndRank); this only narrows the type.
  return rows.flatMap(({ score, finishedAt, ...r }) =>
    score === null || finishedAt === null ? [] : [{ ...r, score, finishedAt }],
  );
}

/** Each player's rank on the board as `viewer` sees it, as it stood at `asOf`; players not ranked then are absent. */
export async function ranksAt(db: Db, viewer: string | null, asOf: Date): Promise<Map<string, number>> {
  const best = bestPerPlayer(db, viewer, asOf);
  // Same order as rankedPlayers, so a rank then and a rank now compare directly.
  const rows = await db
    .with(best)
    .select({ playerId: best.playerId })
    .from(best)
    .orderBy(desc(best.score), asc(best.finishedAt));
  return new Map(rows.map((r, i) => [r.playerId, i + 1]));
}

const RECENT_MS = 15 * 60_000;

/**
 * Runs other players finished in the 15 minutes before `now`. Finished, not started:
 * a run starts on every visit to the ready screen, played or not. Flagged runs don't count.
 */
const finishedRecently = (now: Date, playerId: string | null) =>
  and(
    gt(runs.finishedAt, new Date(now.getTime() - RECENT_MS)),
    isNull(runs.flag),
    playerId ? ne(runs.playerId, playerId) : undefined,
  );

/** How many runs other players finished in the last 15 minutes: how busy the game is. */
export async function recentRuns(db: Db, now: Date, playerId: string | null): Promise<number> {
  const [{ n }] = await db.select({ n: count() }).from(runs).where(finishedRecently(now, playerId));
  return n;
}

/** Who finished those runs: the faces behind `recentRuns`. */
export async function activePlayers(db: Db, now: Date, playerId: string | null): Promise<Set<string>> {
  const rows = await db.selectDistinct({ playerId: runs.playerId }).from(runs).where(finishedRecently(now, playerId));
  return new Set(rows.map((r) => r.playerId));
}

/** Whether a player other than `playerId` already has `name`, whatever its case. */
export async function nameTaken(db: Db, playerId: string, name: string): Promise<boolean> {
  const [row] = await db
    .select({ id: players.id })
    .from(players)
    .where(and(eq(players.nameKey, name.toLowerCase()), ne(players.id, playerId)));
  return row !== undefined;
}

/** Sets the player's display name. False when another player took it since `nameTaken`: name_key is unique. */
export async function saveName(db: Db, playerId: string, name: string): Promise<boolean> {
  const set = { name, nameKey: name.toLowerCase() };
  try {
    await db.insert(players).values({ id: playerId, ...set }).onConflictDoUpdate({ target: players.id, set });
    return true;
  } catch (err) {
    // 23505: unique violation. Drizzle wraps the driver's error in `cause`.
    if (err instanceof DrizzleQueryError && (err.cause as { code?: string } | undefined)?.code === '23505') return false;
    throw err;
  }
}

/** Marks the player as steering with a keyboard. */
export async function saveKeys(db: Db, playerId: string): Promise<void> {
  const set = { keys: true };
  await db.insert(players).values({ id: playerId, ...set }).onConflictDoUpdate({ target: players.id, set });
}

/** Stores the player's country, replacing an older one (they moved, or travelled). */
export async function saveCountry(db: Db, playerId: string, country: string): Promise<void> {
  await db.insert(players).values({ id: playerId, country }).onConflictDoUpdate({ target: players.id, set: { country } });
}
