# PRD: Gutventures

A vertical dodge game through the gut. Mobile web, no sign-in. Why: [DECISIONS.md](DECISIONS.md).

**The loop:** open the link on a phone → tap to start → steer → crash → see score and rank → play again → leaderboard updated.

## Game

- The gut scrolls by on its own. Hold the left or right half of the screen to steer (desktop: ←/→ or A/D). Holding both = no movement.
- Hitting a wall or a fold ends the run.
- Food sits in the tunnel. Whole food refills the fibre meter; junk drains it, and the meter flashes red. Empty meter = "backed up".
- Gets harder with distance: faster, narrower, folds closer together, fibre drains faster. Each is capped, and every section stays passable.
- Score = distance ÷ 10. Runs are capped at 10 minutes.
- The HUD shows which section of the gut you're in. After the rectum: "Flushed!", then the next meal. Runs never end on their own.
- A steering hint shows on the first runs, until you've steered both ways.

## Second chance

- The first death that scores ≥ 150, and ≥ 66% of your best, offers one revive.
- Share the game to take it (desktop: copy the link). You get 7 s to decide, paused while the share sheet is open. Shares can't be verified.
- 3-2-1, then you're back mid-tunnel, with the fibre meter at least half full. You pass through walls and folds for 2 s.
- The server replays the revive as part of the run.

## Game over

- How and where you died: "Backed up! Ran out of fibre in the ileum."
- Score, "New best!" (only when it beats your best; equalling doesn't count), your tier ("Bronze #12", "Rookies": no place, the tier has no end), best.
- One goal everywhere: the start screen, the end card, the HUD and the leaderboard all name the same next score to hit. First match wins:
  1. #1: beat your record.
  2. Relegated in the last 24 hours: win back the tier ("Hit 1,273 to win back bronze").
  3. Top of a tier, or the next tier within 10% of your best: reach it ("Hit 1,273 to reach bronze").
  4. Beating the player above passes several tied players: "Hit 1,086 to jump 3 places".
  5. Else: "Hit 1,086 to pass groovybean28".
- A new best first says what it won ("You're #1! 👑", "Extended your lead!", "Promoted to bronze!", "Passed 14 players!"), then the goal. A run that missed it by under 10% (at most 150) says "So close! 38 more to pass sur".
- The start screen: the goal, then your tier and best. First visit: "294 players. Where do you land?".
- HUD: the goal's badge and score ("BRONZE 1272", "groovybean28 1085") until you pass it, then a brief flash ("Promoted to bronze!", "Passed groovybean28!"). Unranked: your best.
- Play again, Share, Leaderboard. Share comes first only after a brag-worthy run: a new best in the top 10, or one that climbed a tier.

## Players

- Anonymous: a signed, httpOnly cookie that lasts a year. No accounts.
- Default name and avatar come from a hash of the player id: adjective + gut noun + number ("GroovyKefir42"), plus a DiceBear avatar.
- Optional chosen name (✏️): 3–16 letters, numbers or `_`, unique ignoring case. Checks run cheapest first, and each refusal says why in one line:
  1. Rules: staff, generated names, phone numbers
  2. Already taken
  3. Jev (TypeSafe) scores ≥ 0.6 for hateful, sexual, harassing, harmful, disguised or impersonating
- If Jev can't answer, the name isn't saved.
- Country flag from Cloudflare's `CF-IPCountry` header.

## Leaderboard

- A popup over the game: every player by best score. It opens on your own row, so you see where you stand among everyone.
- Ties go to whoever got there first.
- Split into tiers, so every race is small: Top 10, Gold (11–30), Silver (31–70), Bronze (71–150), Rookies (151+). Each tier has its own colour on its header and score chips, and ranks restart in each one ("Silver #3").
- Under the board: your tier ("Silver #4") and the goal ("Hit 1,086 to pass groovybean28").
- Names show in lowercase. The flag sits on the avatar, so the name gets the row's width.
- Shows the number of players and countries.
- Shows that people are playing now. The leaderboard and the start screen say how many runs other players finished in the last 15 minutes, with a pulsing dot. Hidden below 3, so the game never looks empty.
- A top score set within the last hour says how long ago ("Set 4m ago").
- 👑 on #1. A ▲ marks a player who moved up a tier against the board 24 hours ago (rolling); ▼ shows only on your own row.

## Fair play

- A run is flagged when:
  - the game fell more than a minute behind the clock (slowed down, or paused between moves): `slow`
  - it survived all ten minutes, which only a solved run does: `max`
  - it steered faster and more precisely than hands do: many holds under 3 ticks, switching sides with no gap or a gap of 1–3 ticks (people take about 20): `inputs`. Judged only on runs with 60+ side switches.
- Flagged, not refused: its player sees their score, best and rank as usual. Everyone else never sees it: not on the board, in the counts, the ▲▼ or the activity.
- Every run's moves are kept, so a flagged run can be replayed, and cleared by hand (`flag = null`).
- Only real input steers: key and touch events a script dispatches are ignored.
- A run must be begun to finish, so a page open from before an update stops saving until it's reloaded.
- Cloudflare rate-limits `POST /api/runs` per IP.

## Sharing

- Native share sheet, or the clipboard where there isn't one.
- The message depends on the run: top-10 rank, new best, or how you died.
- Short links (`/r` `/b` `/d` `/g` `/s`) redirect with UTM tags, so Umami shows which message brings visitors.

## Share pictures

- Every share sends a picture, sized for an Instagram story: the poo standing on the score, a headline and the address, on the game's pink. Bare, to stop thumbs. The poo dresses for the moment:

  | Share | Poo | Headline |
  |---|---|---|
  | Revive | Angel: halo and wings, standing on a cloud | SECOND LIFE |
  | Death | X'd-out eyes, on crossed bones | The end card's title: OH SH*T! / BACKED UP! |
  | New best | As it is | The rank in the top 10 ("#3 OF 154", 👑 at #1), a promotion's medal (🥇 GOLD! / 🥈 SILVER! / 🥉 BRONZE!), else NEW BEST! |

- The message goes as its caption, so chats get a link to tap. A new best's is short: "new best! 💩 gut.marc.tt/b", "promoted to gold! 💩 gut.marc.tt/b". `/s` is copied too, for an Instagram link sticker.
- Drawn on the phone before the tap, because the share sheet must open straight from it. Where the share sheet can't take a picture (in-app browsers, Android WebView, most desktops), or before it's drawn, the message goes as text.
- Umami's `share` event records the method: `image`, `shared` (text) or `copied`.

## Sound

- Synthesized, no audio files: ZzFX effects, plus a Tone.js loop whose tempo follows your speed.
- M or 🔊 mutes.

## Non-functional

- Mobile-first: portrait, `100dvh`, safe areas, no zoom, scroll or text selection. Pauses when the tab is hidden or the phone turns sideways.
- 60 fps: fixed 1/60 s tick, frames drawn between ticks.
- Deterministic domain: only `+ − × ÷` and an integer PRNG, so Node replays exactly what Safari played. A test enforces it.
- The server never trusts the client's score: it replays seed + moves.
- Privacy: no IP addresses, accounts or health data. Stored: a random id, country, chosen name. Analytics: Umami (cookieless).
- Invalid input → 4xx, never 500.
- `npm test` works on a fresh clone without Docker (PGlite).
- One command for local dev. Deployed as one Docker image on Coolify (Hetzner).
- Look: flat poster style, 3px ink outlines, no shadows, Inter.
  - ink `#151014`, cream `#fff8ec`, pink `#ff4fa0`, yellow `#f7d23e`, green `#2fa35b`, blue `#3d67c2`, coral `#ff6a2e`, poo `#8a5a3c`

## Stack

- Web: Vite, React 19, TypeScript, Tailwind 4, `<canvas>` 2D
- API: Hono on Node, Zod
- DB: Postgres, Drizzle; PGlite in tests
- Tests: Vitest
- Services: TypeSafe (name checks), DiceBear (avatars), Umami (analytics)

## Architecture

```mermaid
flowchart LR
  web["src/web<br/>React + canvas"] --> domain["src/domain<br/>pure game logic"]
  server["src/server<br/>Hono + Drizzle"] --> domain
  web -->|fetch /api| server
```

- Imports point inward. `src/domain` never imports React, Hono or the DB, and never reads the clock.
- The web imports only the server's route *types*, for a typed client.

```mermaid
flowchart LR
  phone[Phone] -->|https| proxy[Coolify proxy]
  proxy --> app["Node container<br/>dist/ + /api"]
  app -->|internal network| pg[(Postgres)]
```

## Game states

```mermaid
stateDiagram-v2
  [*] --> Ready
  Ready --> Playing: tap or key
  Playing --> Offer: death, revive earned
  Playing --> Over: death
  Offer --> Resume: shared
  Offer --> Over: declined or timed out
  Resume --> Playing: 3-2-1
  Over --> Playing: play again
  Over --> Ready: play again, next run not here yet
```

| Function | Contract |
|---|---|
| `rngNext(state)` | mulberry32 step → `{ value, state }` |
| `difficulty(distance)` | `{ speed, tunnelWidth, obstacleEvery, absorb }`; monotonic, capped |
| `step(state, dir)` | one tick, pure; `dir` is -1, 0 or 1; sets `death` to `wall`, `fold` or `backed-up` |
| `revive(state)` | mid-tunnel, fibre ≥ half, 2 s pass-through |
| `replay(seed, ticks, moves, reviveAt?)` | `{ score, dead, revived }`; used by the server and the tests |

A run is fully described by `seed`, `moves` (`[tick, dir]`, recorded only when the direction changes), and the revive tick if one was used.

## Data model

```sql
runs (
  id          uuid primary key,
  player_id   uuid not null,          -- from the signed cookie
  seed        integer not null,
  started_at  timestamptz not null,   -- seed issued
  begun_at    timestamptz,            -- play began; null = never, and it can't finish
  finished_at timestamptz,            -- null = unfinished
  score       integer,                -- null until verified
  revived     boolean not null default false,
  moves       jsonb,                  -- [tick, dir][] as replayed; null on runs from before they were kept
  flag        text                    -- 'slow' | 'max' | 'inputs': off the board but for its player; null = on it
)
index (player_id), index (score desc) where finished_at is not null

players (
  id        uuid primary key,         -- player_id
  country   char(2),                  -- ISO 3166-1 alpha-2
  name      text,                     -- chosen name, as typed
  name_key  text unique               -- lowercased: one player per name
)
```

## API

| Method | Path | Body | Returns |
|---|---|---|---|
| GET | `/api/health` | | `{ ok: true }` |
| POST | `/api/runs` | | `{ runId, seed, recentRuns, players, standing }`; sets the cookie, saves the country |
| POST | `/api/runs/:id/begin` | | 204; the run is timed from now, and may now finish |
| POST | `/api/runs/:id/finish` | `{ ticks, moves, revive?, keys? }` | `{ score, best, newBest, rank, players, was, above: { name, score, places }, tierGoal, moved }` |
| GET | `/api/leaderboard` | | `{ board: [{ rank, name, avatarUrl, score, country, setAgo, moved }], me, players, countries, recentRuns }` |
| PUT | `/api/me/name` | `{ name }` | `{ name }` |
| GET | `/r` `/b` `/d` `/g` `/s` | | 302 to `/` with UTM tags |

```mermaid
sequenceDiagram
  participant C as Phone
  participant S as Hono
  participant D as Postgres
  C->>S: POST /api/runs
  S->>S: read or set signed player_id cookie
  S->>D: insert run (id, player, seed, started_at)
  S-->>C: { runId, seed }
  C->>S: POST /api/runs/:id/begin (tap to start)
  S->>D: begun_at = now
  Note over C: play locally, record direction changes
  C->>S: POST /api/runs/:id/finish { ticks, moves, revive? }
  S->>S: Zod-validate, replay(seed, ticks, moves, revive)
  S->>D: set score, finished_at, moves, flag
  S-->>C: { score, best, rank, ... }
  C->>S: GET /api/leaderboard
  S->>D: best per player, ranked
  S-->>C: { top, me, players, countries, recentRuns }
```

**Validation for `finish`:**

- `ticks`: an integer from 1 to 36,000 (10 min).
- `moves`: ticks strictly increasing and `< ticks`; `dir` in {-1, 0, 1}; no two in a row the same.
- `revive`: a tick before `ticks`. Only applied if the run really died on that tick and had earned the revive.
- The run has begun.
- `ticks / 60` ≤ server time since `begun_at` + 2 s.
- Flagged (`flag`), never refused: see Fair play.

| Case | Status |
|---|---|
| Body or name fails Zod | 400 |
| Run unknown or not yours | 404 |
| Run already finished, or never begun | 409 |
| Too many ticks for the elapsed time; name refused | 422 |
| Jev unavailable | 503 |

**Ranking:** each player's best score, highest first. Ties go to the earlier `finished_at`. Flagged runs count only for their own player.

## Out of scope

- Accounts, native app, multiple levels
- Adaptive difficulty
- Verifying that a share happened
