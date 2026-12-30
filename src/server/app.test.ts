import { expect, it } from 'vitest';
import { createApp } from './app';
import { testDb } from './db/test-db';

it('GET /api/health returns ok', async () => {
  const app = createApp({ db: await testDb(), secret: 'test' });
  const res = await app.request('/api/health');
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ ok: true });
});

it('a short share link redirects to the landing page with its UTM tags', async () => {
  const app = createApp({ db: await testDb(), secret: 'test' });
  const res = await app.request('/b');
  expect(res.status).toBe(302);
  expect(res.headers.get('location')).toBe('/?utm_source=gameover&utm_content=best');
  expect((await app.request('/s')).headers.get('location')).toBe('/?utm_source=story&utm_content=card');
  // Not share links: left to the page fallback.
  for (const path of ['/x', '/bb']) expect((await app.request(path)).status).toBe(404);
});
