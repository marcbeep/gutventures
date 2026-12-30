# S4: Leaderboard and names

Who's top, and what they're called.

## Leaderboard

- One rule ranks everyone: each player's best score, and on a tie, whoever got there first. The top list and "your rank" use the same rule, so they always agree.

```sql
-- best run per player (queries.ts: bestPerPlayer)
select distinct on (player_id) player_id, score, finished_at
from runs where finished_at is not null
order by player_id, score desc, finished_at asc

-- your rank = 1 + players ahead of you (queries.ts: standing)
where score > mine or (score = mine and finished_at < my_finished_at)
```

- `GET /api/leaderboard` returns every ranked player, you, and counts of players and countries. You are one of the board's rows, so your rank and row always agree; the popup scrolls to your row when it opens.
- **Activity:**
  - `recentRuns` counts runs *other* players finished in the last 15 minutes. Your own runs would make an empty game look busy.
  - The web hides it below 3, because "1 run" makes the game look empty.
  - The start screen gets the same count from `POST /api/runs`, so it costs no extra request.
  - Each row's `setAgo` is in seconds, worked out on the server so a wrong phone clock can't show "-3m ago". It's null after an hour.
- **Movement:** `moved` (each row and `me`) is places gained since the board 24 hours ago, negative when fallen, null when not ranked then. The past board is the same ranking over runs finished by then (`ranksAt`), so it needs no stored history.
- The popup is mounted only while open, so every open shows the latest runs.

## Names

- `PUT /api/me/name`. Checks run cheapest first, and each refusal is one line the player sees:

```
not 3–16 letters, numbers or _        → 400
reserved, a generated name, 6+ digits → 422   (rules, no network)
taken by someone else (any case)      → 422
Jev objects                           → 422
Jev doesn't answer                    → 503, nothing saved
```

- **Jev** (`names.ts`):
  - Six yes/no questions: hateful, sexual, harassment, harmful, disguised, impersonation.
  - Blocks if any scores ≥ 0.6, and tells the player the reason with the highest score.
  - 3 s timeout. No API key = names can't be changed.
- `name_key` (the lowercased name) is unique, so the database has the final say on duplicates.
- A chosen name replaces the generated one everywhere. The avatar stays derived.

## Tests

- Best per player, unfinished runs ignored, both kinds of tie.
- Every player listed, you among them.
- Countries shown and counted. Player ids never appear in the response.
- Activity counts only other players' finished runs in the last 15 minutes. Only scores under an hour old get an age.
- Movement: climbing, being overtaken, and arriving within the 24-hour window; a run 25 hours ago counts as before it.
- Names: saved as typed; taken ignoring case; refused by rule without asking Jev; Jev's refusal passed on; nothing saved when Jev is down; bad patterns rejected.
