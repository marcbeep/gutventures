import { zValidator } from '@hono/zod-validator';
import { and, eq, isNull } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import { FinishBody, NameBody, type FinishRes, type LeaderboardRes, type Standing, type StartRunRes } from '../domain/api';
import { TICK_HZ } from '../domain/constants';
import { NAME_RULE } from '../domain/name';
import { replay } from '../domain/replay';
import { standingAt } from '../domain/tiers';
import type { Db } from './db/client';
import {
  activePlayers,
  bestAndRank,
  countryCount,
  nameTaken,
  rankedPlayers,
  ranksAt,
  recentRuns,
  saveCountry,
  saveKeys,
  saveName,
  type RankedPlayer,
} from './db/queries';
import { runs } from './db/schema';
import { flagRun } from './flags';
import { deriveIdentity, ensurePlayerId, getPlayerId, requestCountry } from './identity';
import { NAME_TAKEN, NAMES_DOWN, noNameCheck, ruleCheck, type NameCheck } from './names';

/** Board ranks as of MOVED_WINDOW_MS before `now`: what `movedOf` compares against. */
const ranksThen = (db: Db, viewer: string | null, now: Date) =>
  ranksAt(db, viewer, new Date(now.getTime() - MOVED_WINDOW_MS));

/** Places `playerId` climbed since `then` (negative: fell); null when it wasn't ranked then. */
function movedOf(then: Map<string, number>, playerId: string, rank: number): number | null {
  const was = then.get(playerId);
  return was === undefined ? null : was - rank;
}

/** Where `playerId` stands on `ranked` (rankedPlayers order); null while unranked. */
function standingOn(ranked: RankedPlayer[], then: Map<string, number>, playerId: string): Standing | null {
  const i = ranked.findIndex((r) => r.playerId === playerId);
  if (i === -1) return null;
  return standingAt(ranked, i + 1, movedOf(then, playerId, i + 1), (r) => deriveIdentity(r.playerId, r.name).name);
}

export type AppEnv = { Variables: { db: Db; secret: string; now: () => Date; checkName: NameCheck } };
type AppDeps = { db: Db; secret: string; now?: () => Date; checkName?: NameCheck };

/** Short share links: gut.marc.tt/b redirects to the landing page with the UTM tags Umami reports on. */
const SHARE_LINKS = {
  r: { source: 'gameover', content: 'rank' },
  b: { source: 'gameover', content: 'best' },
  d: { source: 'gameover', content: 'death' },
  g: { source: 'revive', content: 'going' },
  s: { source: 'story', content: 'card' },
} as const;
export type ShareLink = keyof typeof SHARE_LINKS;

/** A top score set within this many seconds shows its age. */
const FRESH_S = 60 * 60;

/** Movement on the board compares ranks now with ranks this long ago: a rolling window. */
const MOVED_WINDOW_MS = 24 * 60 * 60_000;

/** Slack for network and clock jitter when checking a run's length against wall time. */
const ELAPSED_SLACK_MS = 2000;

/** A malformed id is an unknown run, and must not reach Postgres (the uuid cast would throw). */
const runParam = zValidator('param', z.object({ id: z.uuid() }), (r, c) => {
  if (!r.success) return c.json({ error: 'run not found' }, 404);
});

/** Routes are chained on one expression so `hc<AppType>` sees them all. */
export const createApp = ({ db, secret, now = () => new Date(), checkName = noNameCheck }: AppDeps) =>
  new Hono<AppEnv>()
    .use(async (c, next) => {
      c.set('db', db);
      c.set('secret', secret);
      c.set('now', now);
      c.set('checkName', checkName);
      await next();
    })
    .get('/api/health', (c) => c.json({ ok: true }))

    .post('/api/runs', async (c) => {
      const playerId = await ensurePlayerId(c);
      const country = requestCountry(c);
      const seed = crypto.getRandomValues(new Uint32Array(1))[0] >>> 1; // < 2^31: fits `integer`
      const { db } = c.var;
      const now = c.var.now();
      // Every page load starts a run, so this is where a returning player's country is kept up to date.
      const [[run], recent, ranked, then] = await Promise.all([
        db.insert(runs).values({ playerId, seed, startedAt: now }).returning({ id: runs.id }),
        recentRuns(db, now, playerId),
        rankedPlayers(db, playerId),
        ranksThen(db, playerId, now),
        country && saveCountry(db, playerId, country),
      ]);
      return c.json({
        runId: run.id,
        seed,
        recentRuns: recent,
        standing: standingOn(ranked, then, playerId),
        players: ranked.length,
      } satisfies StartRunRes);
    })

    // Play starts now: the run is timed from here, not from when its seed was fetched ahead of time.
    .post('/api/runs/:id/begin', runParam, async (c) => {
      const { id } = c.req.valid('param');
      const { db, now } = c.var;
      const playerId = await getPlayerId(c);
      if (!playerId) return c.json({ error: 'run not found' }, 404);
      const begun = await db
        .update(runs)
        .set({ begunAt: now() })
        .where(and(eq(runs.id, id), eq(runs.playerId, playerId), isNull(runs.finishedAt)))
        .returning({ id: runs.id });
      if (begun.length === 0) return c.json({ error: 'run not found' }, 404);
      return c.body(null, 204);
    })

    .post(
      '/api/runs/:id/finish',
      runParam,
      zValidator('json', FinishBody),
      async (c) => {
        const { id } = c.req.valid('param');
        const { ticks, moves, revive, keys } = c.req.valid('json');
        const { db, now } = c.var;

        const playerId = await getPlayerId(c);
        if (!playerId) return c.json({ error: 'run not found' }, 404);
        const [[run], before] = await Promise.all([
          db
            .select()
            .from(runs)
            .where(and(eq(runs.id, id), eq(runs.playerId, playerId))),
          bestAndRank(db, playerId),
        ]);
        if (!run) return c.json({ error: 'run not found' }, 404);
        if (run.finishedAt) return c.json({ error: 'run already finished' }, 409);
        // A page from before begin existed never calls it: refusing its runs is what gets it reloaded.
        if (!run.begunAt) return c.json({ error: 'run not begun' }, 409);

        const finishedAt = now();
        const playedMs = (ticks * 1000) / TICK_HZ;
        const elapsedMs = finishedAt.getTime() - run.begunAt.getTime();
        if (playedMs > elapsedMs + ELAPSED_SLACK_MS) {
          return c.json({ error: 'run is longer than the time since it began' }, 422);
        }

        const { score, dead, revived } = replay(run.seed, ticks, moves, revive);
        // Flagged, not refused: its player sees the run as usual, so a check that trips tells a cheat nothing.
        const flag = flagRun({ playedMs, elapsedMs, ticks, dead, moves });
        // Conditional update: of two concurrent finishes, only one gets the row back.
        const updated = await db
          .update(runs)
          .set({ score, finishedAt, revived, moves, flag })
          .where(and(eq(runs.id, id), isNull(runs.finishedAt)))
          .returning({ id: runs.id });
        if (updated.length === 0) return c.json({ error: 'run already finished' }, 409);

        const [ranked, then] = await Promise.all([
          rankedPlayers(db, playerId),
          ranksThen(db, playerId, finishedAt),
          keys && saveKeys(db, playerId),
        ]);
        const mine = standingOn(ranked, then, playerId);
        if (!mine) throw new Error(`run ${id} finished but has no standing`);
        return c.json({
          ...mine,
          score,
          players: ranked.length,
          was: before?.rank ?? null,
          newBest: before === null ? score > 0 : score > before.best,
        } satisfies FinishRes);
      },
    )

    .get('/api/leaderboard', async (c) => {
      const { db } = c.var;
      const now = c.var.now();
      const playerId = await getPlayerId(c); // never issues a cookie: a GET has no side effects
      const [rows, countries, recent, before, active] = await Promise.all([
        rankedPlayers(db, playerId),
        countryCount(db, playerId),
        recentRuns(db, now, playerId),
        ranksThen(db, playerId, now),
        activePlayers(db, now, playerId),
      ]);
      // player_id never leaves the server: names and avatars are derived from it.
      const board = rows.map((r, i) => {
        const age = Math.floor((now.getTime() - r.finishedAt.getTime()) / 1000);
        return {
          rank: i + 1,
          score: r.score,
          country: r.country,
          setAgo: age < FRESH_S ? age : null,
          moved: movedOf(before, r.playerId, i + 1),
          active: active.has(r.playerId),
          keys: r.keys ?? false,
          ...deriveIdentity(r.playerId, r.name),
        };
      });
      // Everyone is on the board, so you are one of its rows.
      const mine = board.find((_, i) => rows[i].playerId === playerId);
      return c.json({
        board,
        me: mine ? { rank: mine.rank, best: mine.score, name: mine.name, country: mine.country, moved: mine.moved } : null,
        players: board.length,
        countries,
        recentRuns: recent,
      } satisfies LeaderboardRes);
    })

    // Cheapest checks first: the rules, then whether it's taken, then Jev. Every refusal says why.
    .put(
      '/api/me/name',
      zValidator('json', NameBody, (r, c) => {
        if (!r.success) return c.json({ error: NAME_RULE }, 400);
      }),
      async (c) => {
        const { name } = c.req.valid('json');
        const { db, checkName } = c.var;
        const playerId = await ensurePlayerId(c);
        const refused = ruleCheck(name) ?? ((await nameTaken(db, playerId, name)) ? NAME_TAKEN : null);
        if (refused) return c.json({ error: refused }, 422);
        let verdict: string | null;
        try {
          verdict = await checkName(name);
        } catch (err) {
          console.error('name check failed:', err);
          return c.json({ error: NAMES_DOWN }, 503);
        }
        if (verdict) return c.json({ error: verdict }, 422);
        if (!(await saveName(db, playerId, name))) return c.json({ error: NAME_TAKEN }, 422);
        return c.json({ name });
      },
    )

    // 302, not 301: browsers don't cache it, so a link's tags can change.
    .get(`/:link{${Object.keys(SHARE_LINKS).join('|')}}`, (c) => {
      const { source, content } = SHARE_LINKS[c.req.param('link') as ShareLink];
      return c.redirect(`/?utm_source=${source}&utm_content=${content}`);
    });

export type AppType = ReturnType<typeof createApp>;
