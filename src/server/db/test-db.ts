import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { MIGRATIONS_FOLDER, type Db } from './client';

/** In-process Postgres (WASM) with the real migrations applied. Tests only: no Docker needed. */
export async function testDb(): Promise<Db> {
  const db = drizzle({ client: new PGlite() });
  await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
  return db;
}
