import { existsSync } from 'node:fs';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { createApp } from './app';
import { connect } from './db/client';
import { jevCheck, noNameCheck } from './names';

if (existsSync('.env')) process.loadEnvFile();
const { DATABASE_URL, AUTH_SECRET, TYPESAFE_API_KEY, PORT = '8787' } = process.env;
if (!DATABASE_URL || !AUTH_SECRET) throw new Error('DATABASE_URL and AUTH_SECRET must be set (see .env.example)');

const app = createApp({
  db: await connect(DATABASE_URL),
  secret: AUTH_SECRET,
  // Without a key the game runs, but names can't be changed.
  checkName: TYPESAFE_API_KEY ? jevCheck(TYPESAFE_API_KEY) : noNameCheck,
});

// Order matters: unknown /api/* must 404, not fall through to index.html.
app.all('/api/*', (c) => c.notFound());
app.use('/*', serveStatic({ root: './dist' }));
app.get('*', serveStatic({ path: './dist/index.html' }));

serve({ fetch: app.fetch, port: Number(PORT), hostname: '0.0.0.0' }, (info) =>
  console.log(`api listening on ${info.port}`),
);
