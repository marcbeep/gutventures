import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';

/**
 * What the app needs from a database. Both postgres.js and PGlite satisfy it.
 * Query builder only, never `db.execute`: the two drivers return raw results in different shapes.
 */
export type Db = PgDatabase<PgQueryResultHKT>;

export const MIGRATIONS_FOLDER = 'drizzle';

/** Connects to Postgres and applies pending migrations before anything is served. */
export async function connect(url: string): Promise<Db> {
  const db = drizzle({ client: postgres(url) });
  await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
  return db;
}
