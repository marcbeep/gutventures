# S0: Scaffold and deploy

An empty app, live at gut.marc.tt.

## How

- One package and one `tsconfig.json` for web, server and tests.
- Web: Vite, React, Tailwind. Server: Hono on Node.
- In production, one Node process serves both the web bundle and the API on one port:

```ts
app.all('/api/*', (c) => c.notFound());                    // unknown API routes 404...
app.use('/*', serveStatic({ root: './dist' }));             // ...before files...
app.get('*', serveStatic({ path: './dist/index.html' }));   // ...before the page fallback
```

- In dev, Vite proxies `/api` to the server, so the browser only ever sees one origin and cookies just work.
- The server runs TypeScript directly with `tsx`, so there's no server build step.
- Dockerfile in two stages: build `dist/`, then install production dependencies only.
- Coolify builds the image on every push to `main`.

## Tests

- `GET /api/health` returns `{ ok: true }`.

## Done when

- `https://gut.marc.tt/api/health` returns 200.
- `/api/nope` returns 404, and any other path serves the app.
