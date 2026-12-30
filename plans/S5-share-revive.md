# S5: Sharing and second chance

Sharing is the growth lever, and the revive gives players a reason to share. The flow is the state diagram in the [PRD](../PRD.md#game-states).

## Sharing

- Uses the share sheet, or the clipboard where there isn't one.
- The message is picked by the result (top 10, new best, or how you died). The wording lives in `content.ts`.
- Short links `/r` `/b` `/d` `/g` 302 to `/?utm_source=…&utm_content=…`. Umami counts visits per link, plus a `share` event for every completed share, so you can read visits per share.

## Revive in the domain

- `canRevive`: the run died with a score of at least 150.
- `revive`: back to mid-tunnel, fibre topped up to half, and 120 ticks (2 s) of passing through walls and folds. You can still run out of fibre.
- `replay(seed, ticks, moves, reviveAt)` applies the revive only if the run really died on that tick and had earned it, and only once. A made-up revive tick can't help.
- `runs.revived` records that the run used one.

## Revive in the web

- **Offered** only if the run reaches 66% of your best and the device can share.
- **Offer:**
  - 7 s to decide, paused while the share sheet is open.
  - Any completed share counts; we can't verify more than that.
  - A share that finishes after "End run" doesn't revive.
- **Resume:** 3-2-1, then play on. The poo jumps straight to the middle (`prev = s`), so it doesn't slide there.

## Tests

- A revive puts you mid-tunnel, ignores walls for 2 s, then you're solid again.
- Fibre is topped up, never lowered.
- Replay applies a revive only on its death tick, only once, and only when earned.
- `finish` accepts a revived run and stores `revived`.
- A revived session replays to the same score.
- Short links redirect with their UTM tags; other paths don't.
