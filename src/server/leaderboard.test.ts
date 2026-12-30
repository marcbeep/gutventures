import { randomUUID } from 'node:crypto';
import { generateSignedCookie } from 'hono/cookie';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { LeaderboardRes } from '../domain/api';
import { createApp, type AppType } from './app';
import type { Db } from './db/client';
import { players as playersTable, runs } from './db/schema';
import { testDb } from './db/test-db';
import { deriveIdentity } from './identity';

let db: Db;
let app: AppType;
beforeAll(async () => {
  db = await testDb();
  app = createApp({ db, secret: 'test' });
});
beforeEach(async () => {
  await db.delete(runs);
  await db.delete(playersTable);
});

const T0 = new Date('2026-01-01T00:00:00Z').getTime();
const at = (seconds: number) => new Date(T0 + seconds * 1000);
const nameOf = (playerId: string) => deriveIdentity(playerId).name;

async function addRun(playerId: string, score: number | null, finishedAt: Date | null) {
  await db.insert(runs).values({ playerId, seed: 1, startedAt: at(-60), finishedAt, score });
}

async function leaderboard(playerId?: string, cookie?: string) {
  const header = cookie ?? (playerId ? (await generateSignedCookie('player_id', playerId, 'test')).split(';')[0] : '');
  const res = await app.request('/api/leaderboard', { headers: { cookie: header } });
  expect(res.status).toBe(200);
  expect(res.headers.get('set-cookie')).toBeNull(); // a GET never issues a player
  const body: LeaderboardRes = await res.json();
  return body;
}

it('ranks each player once, by their best run', async () => {
  const [a, b] = [randomUUID(), randomUUID()];
  for (const [i, s] of [10, 50, 30].entries()) await addRun(a, s, at(i));
  await addRun(b, 40, at(5));
  const { board } = await leaderboard();
  expect(board.map(({ rank, name, score }) => ({ rank, name, score }))).toEqual([
    { rank: 1, name: nameOf(a), score: 50 },
    { rank: 2, name: nameOf(b), score: 40 },
  ]);
});

it('ignores unfinished runs', async () => {
  const c = randomUUID();
  await addRun(c, null, null);
  await addRun(randomUUID(), 5, at(0));
  const { board, me, players } = await leaderboard(c);
  expect(board.map((r) => r.name)).not.toContain(nameOf(c));
  expect(me).toBeNull();
  expect(players).toBe(1); // only players with a finished run count
});

it('breaks a tie between players by who got there first', async () => {
  const [a, b] = [randomUUID(), randomUUID()];
  await addRun(a, 50, at(1));
  await addRun(b, 50, at(0));
  const { board, me } = await leaderboard(a);
  expect(board.map((r) => r.name)).toEqual([nameOf(b), nameOf(a)]);
  expect(me).toEqual({ rank: 2, name: nameOf(a), best: 50, country: null, moved: 0 });
});

it('counts a player’s earliest run when they repeat their best', async () => {
  const [a, b] = [randomUUID(), randomUUID()];
  await addRun(a, 50, at(0));
  await addRun(a, 50, at(5));
  await addRun(b, 50, at(2));
  const { board, players } = await leaderboard();
  expect(players).toBe(2); // a player with two runs counts once
  expect(board.map((r) => r.name)).toEqual([nameOf(a), nameOf(b)]);
});

it('has no "me" without a valid cookie', async () => {
  await addRun(randomUUID(), 5, at(0));
  expect((await leaderboard()).me).toBeNull();
  expect((await leaderboard(undefined, 'player_id=forged.signature')).me).toBeNull();
});

it('lists every player, me among them', async () => {
  const players = Array.from({ length: 25 }, () => randomUUID());
  for (const [i, p] of players.entries()) await addRun(p, i + 1, at(i)); // scores 1..25
  const { board, me, players: total } = await leaderboard(players[0]);
  expect(total).toBe(25);
  expect(board.map((r) => r.rank)).toEqual(Array.from({ length: 25 }, (_, i) => i + 1));
  expect(board.map((r) => r.score)).toEqual(Array.from({ length: 25 }, (_, i) => 25 - i));
  expect(me).toEqual({ rank: 25, name: nameOf(players[0]), best: 1, country: null, moved: 0 });
  expect(board[24].name).toBe(me?.name); // last place is a row too
});

it('shows each player’s country, null until one is known', async () => {
  const [a, b] = [randomUUID(), randomUUID()];
  await addRun(a, 50, at(0));
  await addRun(b, 40, at(1));
  await db.insert(playersTable).values({ id: a, country: 'GB' });
  const { board, me } = await leaderboard(a);
  expect(board.map((r) => r.country)).toEqual(['GB', null]);
  expect(me?.country).toBe('GB');
  expect((await leaderboard(b)).me?.country).toBeNull();
});

it('counts the known countries among ranked players', async () => {
  const [a, b, c, d, e] = Array.from({ length: 5 }, () => randomUUID());
  for (const [i, p] of [a, b, c, d].entries()) await addRun(p, 10, at(i));
  await addRun(e, null, null); // never finished: not ranked, so its country doesn't count
  await db.insert(playersTable).values([
    { id: a, country: 'GB' },
    { id: b, country: 'GB' },
    { id: c, country: 'US' },
    { id: e, country: 'FR' },
  ]); // d: country unknown
  expect((await leaderboard()).countries).toBe(2);
});

describe('activity', () => {
  const now = at(30 * 60);
  const live = () => createApp({ db, secret: 'test', now: () => now });

  it('counts other players’ runs finished in the last 15 minutes', async () => {
    const [me, other] = [randomUUID(), randomUUID()];
    await addRun(other, 10, at(20 * 60)); // 10 min ago
    await addRun(other, 20, at(25 * 60));
    await addRun(other, 30, at(10 * 60)); // 20 min ago: too old
    await addRun(other, null, null); // unfinished
    await addRun(me, 40, at(25 * 60)); // mine
    const cookie = (await generateSignedCookie('player_id', me, 'test')).split(';')[0];
    const res = await live().request('/api/leaderboard', { headers: { cookie } });
    const body: LeaderboardRes = await res.json();
    expect(body.recentRuns).toBe(2);
  });

  it('dates a top score set within the hour, and only then', async () => {
    const [fresh, stale] = [randomUUID(), randomUUID()];
    await addRun(fresh, 50, at(26 * 60)); // 4 min ago
    await addRun(stale, 40, at(-60 * 60)); // 90 min ago
    const body: LeaderboardRes = await (await live().request('/api/leaderboard')).json();
    expect(body.board.map((r) => r.setAgo)).toEqual([240, null]);
  });

  it('marks other players who finished a run in the last 15 minutes', async () => {
    const [me, started, finished, stale] = [randomUUID(), randomUUID(), randomUUID(), randomUUID()];
    await addRun(me, 50, at(29 * 60)); // mine: never marked
    await addRun(started, 40, at(-60 * 60));
    await db.insert(runs).values({ playerId: started, seed: 1, startedAt: at(28 * 60) }); // started, not finished
    await addRun(finished, 30, at(20 * 60)); // 10 min ago
    await addRun(stale, 20, at(10 * 60)); // 20 min ago
    const cookie = (await generateSignedCookie('player_id', me, 'test')).split(';')[0];
    const body: LeaderboardRes = await (await live().request('/api/leaderboard', { headers: { cookie } })).json();
    expect(body.board.map((r) => r.active)).toEqual([false, false, true, false]);
  });
});

describe('movement', () => {
  const H = 60 * 60;
  const now = at(30 * H);
  const live = () => createApp({ db, secret: 'test', now: () => now });

  it('compares each rank with the board 24 hours before', async () => {
    const [a, b, c, d, e, f] = Array.from({ length: 6 }, () => randomUUID());
    await addRun(a, 50, at(0)); // 24h ago: a #1, b #2, c #3, e #4
    await addRun(b, 40, at(1));
    await addRun(c, 30, at(2));
    await addRun(e, 20, at(5 * H)); // 25h ago: before the window
    await addRun(f, 10, at(7 * H)); // 23h ago: inside it, so f is unranked 24h ago
    await addRun(c, 60, at(30 * H - 60)); // since: c takes #1
    await addRun(d, 45, at(30 * H - 30)); // since: d arrives
    const cookie = (await generateSignedCookie('player_id', b, 'test')).split(';')[0];
    const body: LeaderboardRes = await (await live().request('/api/leaderboard', { headers: { cookie } })).json();
    expect(body.board.map(({ name, moved }) => ({ name, moved }))).toEqual([
      { name: nameOf(c), moved: 2 },
      { name: nameOf(a), moved: -1 },
      { name: nameOf(d), moved: null },
      { name: nameOf(b), moved: -2 },
      { name: nameOf(e), moved: -1 },
      { name: nameOf(f), moved: null },
    ]);
    expect(body.me?.moved).toBe(-2);
  });
});

it('never exposes player ids', async () => {
  const p = randomUUID();
  await addRun(p, 5, at(0));
  const res = await app.request('/api/leaderboard');
  expect(await res.text()).not.toContain(p);
});
