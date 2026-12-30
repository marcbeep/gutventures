import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { expect, it } from 'vitest';
import { runs } from './schema';
import { testDb } from './test-db';

it('migrations create runs; a new run is unbegun, unfinished, unscored and unflagged', async () => {
  const db = await testDb();
  const playerId = randomUUID();
  const startedAt = new Date('2026-01-01T12:00:00.123Z');
  const [{ id }] = await db.insert(runs).values({ playerId, seed: 2 ** 31 - 1, startedAt }).returning({ id: runs.id });

  const [row] = await db.select().from(runs).where(eq(runs.id, id));
  expect(row).toEqual({
    id,
    playerId,
    seed: 2 ** 31 - 1,
    startedAt,
    begunAt: null,
    finishedAt: null,
    score: null,
    revived: false,
    moves: null,
    flag: null,
  });
  expect(id).toMatch(/^[0-9a-f-]{36}$/);
});
