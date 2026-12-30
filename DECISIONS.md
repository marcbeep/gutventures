# Decisions

Why it's built this way, and what I turned down. What it does: [PRD.md](PRD.md).

## What to build

| Option | Why not |
|---|---|
| Symptom tracker | Crowded, and only useful to people who already have symptoms |
| Myth-or-fact quiz | Played once, and every answer needs medical sign-off |
| **A gut game** | **Chosen:** funny, easy to share, and teaches one idea by playing it |

## Game design

| Decision | Why | Instead of |
|---|---|---|
| A fibre meter that runs out | The message becomes a rule: skip whole food and you back up | Points for eating, or facts between runs |
| Whole vs junk food | Every item is a choice, not a free pickup | Only good food |
| Real gut sections, looping | You learn the order of the gut without being taught | Generic levels |
| Share to get a second chance | Asks for a share at the moment you most want to keep going | Ads to revive, or no revive |
| Same world for everyone at the same distance | Scores stay comparable on the leaderboard | Difficulty that adapts to each player |

## Technical

| Decision | Why | Instead of | Cost |
|---|---|---|---|
| Mobile web app | Opens straight from a TikTok or Instagram link, no install. That's what makes the share loop work | Native app (Expo) | No app store or push notifications. Some browser features are missing (no vibration on iOS) |
| The server replays every run | A score can't be faked by editing a request. One engine runs in both places | Trusting the client's score, or a signed score (the key would ship in the bundle) | The game code may only use basic maths. Changing any game number invalidates old runs. A bot can still play |
| Flagged runs hidden, no flag shown | A run that trips a check is missing from the board for everyone but its player, who sees nothing different. Nobody is accused in public, and a cheat learns nothing about which check tripped | A 🚩 on the board, or refusing the run | A real player wrongly flagged never finds out; flags are reviewed and cleared by hand |
| Input checks set from real runs | Thresholds sit above all 140 human runs and below all 14 bot runs on record (a console bot, Dec 2026). Short runs aren't judged: a burst of two-thumb wiggling looks quick too | Reaction times, which the bot already fakes; thresholds guessed up front | A bot tuned to switch like people (gaps of ~20 ticks) gets through |
| Ignore script-dispatched input (`isTrusted`) | Three lines stop bots that send key events from the console, like the one seen | Hiding the game state from the console | A bot that drives the browser (Playwright, CDP) sends real-looking events |
| A run must be begun to finish | An open page keeps its old code across deploys; refusing its runs gets it reloaded, so fixes reach it. Old tabs also timed runs wrongly and were flagged `slow` | Accepting unbegun runs | An old tab's scores stop saving until it's reloaded |
| Cloudflare rate limit on `POST /api/runs` | No app code. Stops runs being started in bulk | Turnstile, Bot Fight Mode | Doesn't stop one cheated run. Turnstile wouldn't either: a cheat passes it once by hand. Bot Fight Mode can't be exempted from the API |
| Anonymous signed cookie | No friction from a shared link, and no personal data | Sign-in | A new phone or a cleared browser means a new player |
| Plain canvas, no game engine | Small bundle, full control of the fixed tick, and the art is simple shapes | Phaser, PixiJS | Rendering, input and the loop are written by hand |
| Name checks: rules, then Jev | Rules are free and catch the obvious. Jev catches disguised words a list misses | A word list only, or no chosen names | An outside service. If it's down, names can't change |
| Postgres, with PGlite in tests | Ranking is one SQL query. Tests run real Postgres without Docker | SQLite, Redis sorted sets | One more service to deploy |
| One container for web and API | One origin, so cookies just work. One deploy | A static host plus a separate API | No CDN for the assets |

## Left out

- **Accounts:** friction from a shared link, and a cookie is enough for a leaderboard.
- **Multiple levels:** the looping gut keeps runs endless without designing more content.
- **A separate story button:** to a player, posting a story and sharing are the same thing.
- **Verifying a share:** platforms don't report whether one happened.

## Next

- More input checks from the kept moves, such as reaction times no person has. The game is deterministic, so a bot with the seed can work out the perfect run offline (`fixtures/solved-run.json`).
- A replay viewer for reviewing flagged runs.
- Clear out unfinished runs.
- A daily seed: everyone plays the same gut.

## How it was built

- One plan per slice, built by a coding agent against that plan's tests, then played on a real phone and tuned.
- Tests set the contract: passability over 200 seeds, a recorded run, and every 4xx case.
- By hand: the difficulty, the name check's threshold (against 68 labelled names) and all the copy.
