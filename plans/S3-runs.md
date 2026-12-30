# S3: Verified runs

Scores the server works out for itself, tied to an anonymous player. The request flow is the sequence diagram in the [PRD](../PRD.md#api).

## How

- **Database:**
  - Postgres through Drizzle. Migrations are generated, committed, and run on server start.
  - Tests use PGlite (Postgres compiled to WASM) with the same migrations.
  - Query builder only: the two drivers return raw results in different shapes.
- **App factory:**
  - `createApp({ db, secret, now, checkName })` takes everything from outside, so tests control the DB and the clock.
  - Routes are chained on one expression, so the web gets a typed client (`hc<AppType>`) for free.
- **Identity** (`identity.ts`):
  - A signed, httpOnly `player_id` cookie: a random UUID that lasts a year.
  - Only routes that change something (POST, PUT) issue one; a GET never does.
  - Name and avatar come from a sha256 of the id, so the id never leaves the server.
- **Country:** read from `CF-IPCountry` at every run start and stored in `players`.
- **Seed:** from `crypto`, below 2³¹ so it fits an `integer`.
- **Finish** checks in this order, cheapest first:

```
id not a UUID            → 404   (never reaches Postgres)
body fails Zod           → 400
run isn't yours          → 404
already finished         → 409
more ticks than time     → 422   (elapsed + 2 s slack)
replay → score
update … where finished_at is null   → 409 if another finish got there first
```

- **Web** (`App.tsx`):
  - Asks for the next run in the background on Ready and on the end card, so Play again starts at once. A tap never waits for it: Play again goes back to Ready only if the run hasn't arrived.
  - If the run hasn't arrived or the API is down, the game plays on a local seed and shows "Score not saved".
  - A late response after Play again is ignored.
- **Fixture:** a real recorded run (`seed`, `ticks`, `moves`, `score`) pins replay. Re-record it whenever domain numbers change.

## Tests

- The cookie is signed, httpOnly, Lax and lasts a year. It's reused when sent back; a tampered one counts as none.
- Derived names are stable and never contain the id.
- Migrations run on PGlite; a new run is unfinished and unscored.
- The fixture replays to its recorded score. The best score is reported, not the latest.
- Every 400, 404, 409 and 422 case.
- Country is stored, updated on a revisit, and kept when a visit has none.
