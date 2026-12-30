import { randomUUID } from 'node:crypto';
import { generateSignedCookie } from 'hono/cookie';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { LeaderboardRes } from '../domain/api';
import { NAME_RULE } from '../domain/name';
import { createApp, type AppType } from './app';
import type { Db } from './db/client';
import { players, runs } from './db/schema';
import { testDb } from './db/test-db';
import { jevCheck, NAME_TAKEN, NAMES_DOWN, type NameCheck } from './names';

let db: Db;
let app: AppType;
let jev: NameCheck; // what the fake Jev answers
let asked: string[]; // names it was asked about

beforeAll(async () => {
  db = await testDb();
  app = createApp({ db, secret: 'test', checkName: (name) => (asked.push(name), jev(name)) });
});
beforeEach(async () => {
  await db.delete(runs);
  await db.delete(players);
  jev = async () => null;
  asked = [];
});

const cookieOf = async (playerId: string) => (await generateSignedCookie('player_id', playerId, 'test')).split(';')[0];

async function rename(playerId: string, name: string) {
  const res = await app.request('/api/me/name', {
    method: 'PUT',
    headers: { cookie: await cookieOf(playerId), 'content-type': 'application/json' },
    body: JSON.stringify({ name }),
  });
  return { status: res.status, body: (await res.json()) as { name?: string; error?: string } };
}

async function boardName(playerId: string) {
  await db.insert(runs).values({ playerId, seed: 1, startedAt: new Date(0), finishedAt: new Date(1), score: 5 });
  const res = await app.request('/api/leaderboard', { headers: { cookie: await cookieOf(playerId) } });
  const { board, me }: LeaderboardRes = await res.json();
  return { row: board[0].name, me: me?.name };
}

describe('PUT /api/me/name', () => {
  it('saves a clean name, shown as typed on the leaderboard', async () => {
    const p = randomUUID();
    expect(await rename(p, 'MarcoPolo')).toEqual({ status: 200, body: { name: 'MarcoPolo' } });
    expect(await boardName(p)).toEqual({ row: 'MarcoPolo', me: 'MarcoPolo' });
  });

  it('refuses a name another player has, whatever the case, without asking Jev', async () => {
    const [a, b] = [randomUUID(), randomUUID()];
    await rename(a, 'Marc');
    expect(await rename(b, 'mARC')).toEqual({ status: 422, body: { error: NAME_TAKEN } });
    expect(await rename(a, 'MARC')).toMatchObject({ status: 200 }); // changing the case of your own name is fine
    expect(asked).toEqual(['Marc', 'MARC']);
  });

  it('refuses a name another player took while Jev was checking it', async () => {
    jev = async () => {
      await db.insert(players).values({ id: randomUUID(), name: 'Marc', nameKey: 'marc' });
      return null;
    };
    expect(await rename(randomUUID(), 'MARC')).toEqual({ status: 422, body: { error: NAME_TAKEN } });
  });

  it.each([
    ['admin_1', 'No impersonations!'],
    ['spicykefir75', 'No impersonations!'], // someone else's generated name
    ['07700900123', 'Keep your number private!'],
  ])('refuses %s by rule, without asking Jev', async (name, error) => {
    expect(await rename(randomUUID(), name)).toEqual({ status: 422, body: { error } });
    expect(asked).toEqual([]);
  });

  it('passes on what Jev objects to, and saves nothing', async () => {
    jev = async () => 'No hate speech!';
    const p = randomUUID();
    expect(await rename(p, 'Whatever')).toEqual({ status: 422, body: { error: 'No hate speech!' } });
    expect(await db.select().from(players)).toEqual([]);
  });

  it('saves nothing when Jev cannot answer', async () => {
    jev = () => Promise.reject(new Error('timeout'));
    expect(await rename(randomUUID(), 'Whatever')).toEqual({ status: 503, body: { error: NAMES_DOWN } });
    expect(await db.select().from(players)).toEqual([]);
  });

  it.each(['ab', 'a'.repeat(17), 'marco p', 'Zoë', 'name!'])('400 for %j', async (name) => {
    expect(await rename(randomUUID(), name)).toEqual({ status: 400, body: { error: NAME_RULE } });
  });
});

describe('jevCheck', () => {
  const answering = (nouls: Record<string, number>, status = 200) =>
    jevCheck('key', async () =>
      Response.json({ answers: Object.fromEntries(Object.entries(nouls).map(([k, noul]) => [k, { type: 'noul', noul }])) }, { status }),
    );

  it('says what the highest-scoring problem at or over 0.6 is', async () => {
    expect(await answering({ hateful: 0.9, impersonation: 0.62, sexual: 0.1 })('x')).toBe('No hate speech!');
    expect(await answering({ hateful: 0.1, sexual: 0.6 })('x')).toBe('Keep it clean!');
  });

  it('allows a name when everything is under 0.6', async () => {
    expect(await answering({ hateful: 0.59, disguised: 0.48 })('x')).toBeNull();
  });

  it('throws when Jev fails', async () => {
    await expect(answering({}, 402)('x')).rejects.toThrow('Jev 402');
  });
});
