import { randomUUID } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp, type AppType } from './app';
import { testDb } from './db/test-db';
import { deriveIdentity, ensurePlayerId, getPlayerId } from './identity';

describe('deriveIdentity', () => {
  it('is stable for a player', () => {
    const id = randomUUID();
    expect(deriveIdentity(id)).toEqual(deriveIdentity(id));
  });

  it('gives an Adjective + Noun + number name and never leaks the id', () => {
    for (let i = 0; i < 1000; i++) {
      const id = randomUUID();
      const { name, avatarUrl } = deriveIdentity(id);
      expect(name).toMatch(/^[A-Z][a-z]+[A-Z][a-z]+\d{1,2}$/);
      expect(avatarUrl).not.toContain(id);
    }
  });
});

describe('player cookie', () => {
  let app: AppType;
  beforeAll(async () => {
    app = createApp({ db: await testDb(), secret: 'test' });
    app.post('/ensure', async (c) => c.json({ id: await ensurePlayerId(c) }));
    app.get('/peek', async (c) => c.json({ id: await getPlayerId(c) }));
  });
  const cookieOf = (res: Response) => res.headers.get('set-cookie')?.split(';')[0] ?? '';

  it('is issued signed, httpOnly, Lax, for a year', async () => {
    const res = await app.request('/ensure', { method: 'POST' });
    const setCookie = res.headers.get('set-cookie') ?? '';
    expect(setCookie).toMatch(/^player_id=/);
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('SameSite=Lax');
    expect(setCookie).toContain('Max-Age=31536000');
    expect(setCookie).toContain('Path=/');
  });

  it('keeps the same player when the cookie comes back', async () => {
    const first = await app.request('/ensure', { method: 'POST' });
    const { id } = await first.json();
    const again = await app.request('/ensure', { method: 'POST', headers: { cookie: cookieOf(first) } });
    expect(await again.json()).toEqual({ id });
    expect(again.headers.get('set-cookie')).toBeNull();
  });

  it('treats a tampered cookie as no cookie', async () => {
    const first = await app.request('/ensure', { method: 'POST' });
    const { id } = await first.json();
    const cookie = cookieOf(first);
    const i = 'player_id='.length;
    const tampered = cookie.slice(0, i) + (cookie[i] === 'a' ? 'b' : 'a') + cookie.slice(i + 1);

    const peek = await app.request('/peek', { headers: { cookie: tampered } });
    expect(await peek.json()).toEqual({ id: null });
    expect(peek.headers.get('set-cookie')).toBeNull();

    const reissued = await app.request('/ensure', { method: 'POST', headers: { cookie: tampered } });
    expect((await reissued.json()).id).not.toBe(id);
    expect(reissued.headers.get('set-cookie')).toMatch(/^player_id=/);
  });
});
