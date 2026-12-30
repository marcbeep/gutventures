import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { LeaderboardRes, StartRunRes } from '../domain/api';
import { TICK_HZ, type GameState } from '../domain/constants';
import { canRevive, createGame, revive, score, step } from '../domain/game';
import { createApp, type AppType } from './app';
import type { Db } from './db/client';
import { players, runs } from './db/schema';
import { testDb } from './db/test-db';
import { deriveIdentity } from './identity';
import fixture from './fixtures/recorded-run.json';

let db: Db;
let app: AppType;
let t: Date;

beforeAll(async () => {
  db = await testDb();
  app = createApp({ db, secret: 'test', now: () => t });
});
beforeEach(async () => {
  await db.delete(runs);
  await db.delete(players);
  t = new Date('2026-01-01T00:00:00Z');
});

const later = (ms: number) => (t = new Date(t.getTime() + ms));

/** Fetches a run's seed, as the page does ahead of play. */
async function fetchRun(cookie = '', country?: string) {
  const headers: Record<string, string> = country ? { cookie, 'cf-ipcountry': country } : { cookie };
  const res = await app.request('/api/runs', { method: 'POST', headers });
  const body: StartRunRes = await res.json();
  return { res, ...body, cookie: res.headers.get('set-cookie')?.split(';')[0] ?? cookie };
}

function begin(runId: string, cookie: string) {
  return app.request(`/api/runs/${runId}/begin`, { method: 'POST', headers: { cookie } });
}

/** Fetches a run and begins playing it at once. */
async function start(cookie = '', country?: string) {
  const run = await fetchRun(cookie, country);
  await begin(run.runId, run.cookie);
  return run;
}

function finish(runId: string, body: unknown, cookie: string) {
  return app.request(`/api/runs/${runId}/finish`, {
    method: 'POST',
    headers: { cookie, 'content-type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

/** Starts a run on the fixture's seed, as if the fixture had been played on it. */
async function startFixture(cookie = '') {
  const run = await start(cookie);
  await db.update(runs).set({ seed: fixture.seed }).where(eq(runs.id, run.runId));
  return run;
}

/** Wall time a run of `ticks` takes to play, in whole ms. */
const playMs = (ticks: number) => Math.floor((ticks * 1000) / TICK_HZ);

describe('POST /api/runs', () => {
  it('issues a seed and a player cookie', async () => {
    const { res, seed, cookie } = await start();
    expect(res.status).toBe(200);
    expect(Number.isInteger(seed) && seed >= 0 && seed < 2 ** 31).toBe(true);
    expect(cookie).toMatch(/^player_id=/);
  });

  it('reuses the player from the cookie', async () => {
    const first = await start();
    const second = await start(first.cookie);
    expect(second.res.headers.get('set-cookie')).toBeNull();
    const rows = await db.select({ playerId: runs.playerId }).from(runs);
    expect(new Set(rows.map((r) => r.playerId)).size).toBe(1);
  });

  it('stores the country from Cloudflare, updates it on a revisit, keeps it when a visit has none', async () => {
    const countries = async () => (await db.select({ country: players.country }).from(players)).map((r) => r.country);
    const first = await start('', 'GB');
    expect(await countries()).toEqual(['GB']);
    await start(first.cookie, 'FR');
    expect(await countries()).toEqual(['FR']);
    for (const cc of [undefined, 'XX', 'T1', 'fr', 'GBR']) await start(first.cookie, cc);
    expect(await countries()).toEqual(['FR']);
  });
});

describe('POST /api/runs/:id/finish', () => {
  it('scores by replaying the recorded run, not by trusting the client', async () => {
    const run = await startFixture();
    later(10 * 60_000);
    const res = await finish(run.runId, { ticks: fixture.ticks, moves: fixture.moves }, run.cookie);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      score: fixture.score,
      best: fixture.score,
      rank: 1,
      players: 1,
      was: null,
      newBest: true,
      above: null,
      tierGoal: null,
      moved: null,
    });
  });

  it('says who is around you: before the next run, and after one with the rank it started from', async () => {
    const others = [fixture.score + 100, fixture.score - 1, fixture.score - 2].map((score) => ({ id: randomUUID(), score }));
    await db
      .insert(runs)
      .values(others.map(({ id, score }) => ({ playerId: id, seed: 1, startedAt: t, begunAt: t, finishedAt: t, score })));
    const rival = (i: number) => ({ name: deriveIdentity(others[i].id).name, score: others[i].score, places: 1 });

    const first = await start();
    expect(first.standing).toBeNull();
    expect(first.players).toBe(3);
    const zero = await finish(first.runId, { ticks: 1, moves: [] }, first.cookie);
    expect(await zero.json()).toMatchObject({ rank: 4, was: null, newBest: false, above: rival(2), tierGoal: null });

    const second = await startFixture(first.cookie);
    expect(second.players).toBe(4);
    expect(second.standing).toEqual({ rank: 4, best: 0, above: rival(2), tierGoal: null, moved: null });
    later(10 * 60_000);
    const res = await finish(second.runId, { ticks: fixture.ticks, moves: fixture.moves }, first.cookie);
    expect(await res.json()).toMatchObject({ rank: 2, was: 4, players: 4, newBest: true, above: rival(0), moved: null });
  });

  it('counts the places a tie above you is worth', async () => {
    const others = [randomUUID(), randomUUID()];
    await db.insert(runs).values(
      others.map((playerId, i) => {
        const at = new Date(t.getTime() + i); // the later tie ranks below
        return { playerId, seed: 1, startedAt: at, begunAt: at, finishedAt: at, score: 5 };
      }),
    );
    later(1000);
    const run = await start();
    const res = await finish(run.runId, { ticks: 1, moves: [] }, run.cookie);
    expect(await res.json()).toMatchObject({ rank: 3, above: { name: deriveIdentity(others[1]).name, score: 5, places: 2 } });
  });

  it('shows how far you moved on the board in the last 24 hours', async () => {
    const run = await startFixture();
    later(10 * 60_000);
    await finish(run.runId, { ticks: fixture.ticks, moves: fixture.moves }, run.cookie);
    later(25 * 60 * 60_000);
    const id = randomUUID();
    await db.insert(runs).values({ playerId: id, seed: 1, startedAt: t, begunAt: t, finishedAt: t, score: fixture.score + 1 });
    const next = await start(run.cookie);
    expect(next.standing).toMatchObject({ rank: 2, moved: -1 });
  });

  it('reports the best score, not the latest', async () => {
    const first = await startFixture();
    later(10 * 60_000);
    await finish(first.runId, { ticks: fixture.ticks, moves: fixture.moves }, first.cookie);
    const second = await start(first.cookie);
    const res = await finish(second.runId, { ticks: 1, moves: [] }, first.cookie);
    expect(await res.json()).toMatchObject({ score: 0, best: fixture.score, rank: 1, players: 1, newBest: false });
  });

  it('does not count equalling your best as a new best', async () => {
    const first = await startFixture();
    later(10 * 60_000);
    await finish(first.runId, { ticks: fixture.ticks, moves: fixture.moves }, first.cookie);
    const second = await startFixture(first.cookie);
    later(10 * 60_000);
    const res = await finish(second.runId, { ticks: fixture.ticks, moves: fixture.moves }, first.cookie);
    expect(await res.json()).toMatchObject({ score: fixture.score, best: fixture.score, newBest: false });
  });

  it('replays a revive: the run carries on past its first death', async () => {
    const crash = (s: GameState) => {
      while (!s.death) s = step(s, 0);
      return s;
    };
    let seed = 1;
    while (!canRevive(crash(createGame(seed)))) seed++; // a no-input run that earns its revive
    const first = crash(createGame(seed));
    const second = crash(revive(first));
    const run = await start();
    await db.update(runs).set({ seed }).where(eq(runs.id, run.runId));
    later(10 * 60_000);
    const res = await finish(run.runId, { ticks: second.tick, moves: [], revive: first.tick }, run.cookie);
    expect(await res.json()).toMatchObject({ score: score(second) });
    const [row] = await db.select({ revived: runs.revived }).from(runs).where(eq(runs.id, run.runId));
    expect(row.revived).toBe(true);
  });

  it('marks a player who steers with keys, for good', async () => {
    const keyboard = await start();
    await finish(keyboard.runId, { ticks: 1, moves: [], keys: true }, keyboard.cookie);
    const again = await start(keyboard.cookie);
    await finish(again.runId, { ticks: 1, moves: [], keys: false }, keyboard.cookie);
    later(1000); // a later tie ranks below, so each player has their own rank
    const touch = await start();
    await finish(touch.runId, { ticks: 1, moves: [] }, touch.cookie);

    const keysOf = async (cookie: string) => {
      const res = await app.request('/api/leaderboard', { headers: { cookie } });
      const { board, me }: LeaderboardRes = await res.json();
      return board.find((row) => row.rank === me?.rank)?.keys;
    };
    expect(await keysOf(keyboard.cookie)).toBe(true);
    expect(await keysOf(touch.cookie)).toBe(false);
  });

  it.each([
    ['ticks 0', { ticks: 0, moves: [] }],
    ['ticks over the cap', { ticks: 36_001, moves: [] }],
    ['fractional ticks', { ticks: 1.5, moves: [] }],
    ['unknown direction', { ticks: 10, moves: [[1, 2]] }],
    ['repeated tick', { ticks: 10, moves: [[5, 1], [5, -1]] }],
    ['ticks going back', { ticks: 10, moves: [[5, 1], [3, -1]] }],
    ['same direction twice', { ticks: 10, moves: [[5, 1], [6, 1]] }],
    ['move at or after the end', { ticks: 10, moves: [[10, 1]] }],
    ['revive at or after the end', { ticks: 10, moves: [], revive: 10 }],
    ['revive at tick 0', { ticks: 10, moves: [], revive: 0 }],
    ['not JSON', '{"ticks":'],
  ])('400: %s', async (_, body) => {
    const run = await start();
    expect((await finish(run.runId, body, run.cookie)).status).toBe(400);
  });

  it('404: unknown run, malformed id, no cookie, someone else’s run', async () => {
    const mine = await start();
    const theirs = await start();
    const body = { ticks: 1, moves: [] };
    expect((await finish(randomUUID(), body, mine.cookie)).status).toBe(404);
    expect((await finish('not-a-uuid', body, mine.cookie)).status).toBe(404);
    expect((await finish(mine.runId, body, '')).status).toBe(404);
    expect((await finish(mine.runId, body, theirs.cookie)).status).toBe(404);
  });

  it('409: a run finishes once', async () => {
    const run = await start();
    const body = { ticks: 1, moves: [] };
    expect((await finish(run.runId, body, run.cookie)).status).toBe(200);
    expect((await finish(run.runId, body, run.cookie)).status).toBe(409);
  });

  it('422: a run cannot be longer than the time since it started (+2 s slack)', async () => {
    const tooLong = await start();
    const justRight = await start(tooLong.cookie);
    later(5000);
    expect((await finish(tooLong.runId, { ticks: 7 * 60 + 1, moves: [] }, tooLong.cookie)).status).toBe(422);
    expect((await finish(justRight.runId, { ticks: 7 * 60, moves: [] }, tooLong.cookie)).status).toBe(200);
  });
});

describe('POST /api/runs/:id/begin', () => {
  it('404: unknown run, malformed id, no cookie, someone else’s run, a finished run', async () => {
    const mine = await start();
    const theirs = await start();
    expect((await begin(randomUUID(), mine.cookie)).status).toBe(404);
    expect((await begin('not-a-uuid', mine.cookie)).status).toBe(404);
    expect((await begin(mine.runId, '')).status).toBe(404);
    expect((await begin(mine.runId, theirs.cookie)).status).toBe(404);
    await finish(mine.runId, { ticks: 1, moves: [] }, mine.cookie);
    expect((await begin(mine.runId, mine.cookie)).status).toBe(404);
  });
});

describe('fair play', () => {
  const body = { ticks: fixture.ticks, moves: fixture.moves };
  const flagOf = async (runId: string) =>
    (await db.select({ flag: runs.flag }).from(runs).where(eq(runs.id, runId)))[0].flag;
  const board = async (cookie: string): Promise<LeaderboardRes> =>
    (await app.request('/api/leaderboard', { headers: { cookie } })).json();

  it('times a run from when play begins, and keeps its moves', async () => {
    const run = await fetchRun();
    await db.update(runs).set({ seed: fixture.seed }).where(eq(runs.id, run.runId));
    later(5 * 60_000); // the seed came early, and the player sat on the ready screen
    expect((await begin(run.runId, run.cookie)).status).toBe(204);
    later(playMs(fixture.ticks));
    expect((await finish(run.runId, body, run.cookie)).status).toBe(200);
    const [row] = await db.select({ flag: runs.flag, moves: runs.moves }).from(runs).where(eq(runs.id, run.runId));
    expect(row).toEqual({ flag: null, moves: fixture.moves });
  });

  it('409: a run never begun can’t finish (a page from before begin existed)', async () => {
    const run = await fetchRun();
    later(10_000);
    expect((await finish(run.runId, { ticks: 1, moves: [] }, run.cookie)).status).toBe(409);
  });

  it('keeps a flagged run off the board for everyone but its player', async () => {
    const onTime = await startFixture();
    const slowed = await startFixture();
    later(playMs(fixture.ticks) + 60_000);
    await finish(onTime.runId, body, onTime.cookie);
    later(1);
    const res = await finish(slowed.runId, body, slowed.cookie);
    // Its player sees nothing different: the tie with an earlier run ranks second.
    expect(await res.json()).toMatchObject({ score: fixture.score, best: fixture.score, rank: 2, players: 2 });
    expect(await flagOf(onTime.runId)).toBeNull();
    expect(await flagOf(slowed.runId)).toBe('slow');

    const other = await board((await start()).cookie);
    expect(other.board.map((r) => r.rank)).toEqual([1]);
    expect(other).toMatchObject({ players: 1, recentRuns: 1 });
    const own = await board(slowed.cookie);
    expect(own.me).toMatchObject({ rank: 2, best: fixture.score });
    expect(own.players).toBe(2);
  });
});
