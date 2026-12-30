# Plans

The [PRD](../PRD.md) says what the game does. These plans say how it's built: one per slice, in build order.

| Slice | Plan | Builds on |
|---|---|---|
| S0 | [Scaffold and deploy](S0-scaffold.md) | – |
| S1 | [Engine](S1-engine.md) | S0 |
| S2 | [Playable](S2-playable.md) | S1 |
| S3 | [Verified runs](S3-runs.md) | S1 |
| S4 | [Leaderboard and names](S4-leaderboard-names.md) | S3 |
| S5 | [Sharing and second chance](S5-share-revive.md) | S2, S3 |
| S6 | [Sound](S6-sound.md) | S2 |
| S7 | [Share pictures](S7-share-pictures.md) | S4, S5 |

## Layout

```
src/domain/   game rules, shared by web and server (pure TS)
src/server/   Hono API + Postgres
src/web/      React screens + canvas game
drizzle/      SQL migrations (generated, committed)
```

Tests sit next to the code they test (`*.test.ts`).

## Scripts

- `npm run dev`: Postgres in Docker, API on :8787, Vite on :5173 (proxies `/api`)
- `npm test`: Vitest. Server tests use PGlite, so no Docker
- `npm run check`: lint, types, tests
- `npm run build`: web bundle into `dist/`
- `npm start`: production server (runs TypeScript with `tsx`, no build step)
- `npm run db:generate`: new migration from `schema.ts`

Env: `DATABASE_URL`, `AUTH_SECRET`, `PORT` (8787), `TYPESAFE_API_KEY` (optional: without it, names can't be changed).

## Shared names

The world is measured in units, not pixels: 360 wide, with a 640-tall view. `y` grows in the direction of travel.

```ts
type Dir = -1 | 0 | 1;
type Move = [tick: number, dir: Dir];   // recorded only when the direction changes

type GameState = {
  tick, distance, x,                    // the player sits at y = distance
  death: 'wall' | 'fold' | 'backed-up' | null,
  rng,                                  // RNG state lives here, so step stays pure
  segments, obstacles, pickups,         // the world around the player
  bulk,                                 // fibre meter, 0–100
  bite: 'whole' | 'junk' | null,        // what was eaten this tick
  ghost,                                // ticks left passing through walls after a revive
};
```

## Ground rules

- `src/domain` never imports React, Hono or the DB, and never reads the clock.
- `src/domain` only uses `+ − × ÷`, `Math.floor/min/max/abs/imul`, with bitwise ops in `rng.ts` only. That way Node replays exactly what Safari played. `purity.test.ts` enforces it.
- Changing any number in `src/domain` changes every replay. When you do, re-record the fixture and clear `runs` in prod.
