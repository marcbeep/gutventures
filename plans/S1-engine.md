# S1: Engine

The game rules as pure functions. The browser plays them and the server replays them to the same score.

## Why it must be deterministic

The server never trusts the client's score: it re-runs the whole game from the seed and the moves. So Node and Safari must compute exactly the same numbers. That rules out `Math.sin`, `Math.random` and the clock; basic arithmetic and our own RNG are safe.

## How

- **RNG** (`rng.ts`): mulberry32. Its state is part of `GameState`, so `step` stays pure.
- **Difficulty** (`difficulty.ts`) rises in a straight line with distance, then holds at a cap:

| | Start | Cap |
|---|---|---|
| Speed (units/tick) | 3.5 | 6 |
| Tunnel width | 224 | 128 |
| Gap between folds | 320 | 200 |
| Fibre drain (per tick) | 0.08 | 0.22 |

- **World** (`world.ts`):
  - The tunnel is a stack of 16-unit segments whose centre drifts smoothly.
  - Every so often comes a fold: a full-width row with one hole. One food sits between each pair of folds.
  - The world is generated ahead of the player and dropped behind. The generator works out where it is from the end of the arrays, so the world depends only on the seed.
- **Always passable:** the generator only uses half of what the player can physically reach. Walls never drift faster than the player can follow, each hole is reachable from the one before, and food lies on that path.
- **Fibre** (`fibre.ts`):
  - The meter runs 0–100 and starts full.
  - It drains every tick. Whole food adds 25 and junk takes 25; 30% of food is junk.
- **One tick** (`game.ts`). `step(state, dir)` returns a new state and never changes the old one. Once dead, the state stays dead.

```
x        += dir × 4
distance += speed
extend the world ahead, drop what's behind
eat any food touched, drain fibre
hit a wall or fold?  → dead ('wall' / 'fold')
fibre ≤ 0?           → dead ('backed-up')     a crash on the same tick wins
```

- **Hitbox:** 22 units wide, smaller than the 32-unit poo, because the poo tapers.
- **Replay** (`replay.ts`): `replay(seed, ticks, moves)` re-runs the run. A move `[t, dir]` applies from tick `t` onwards.

## Tests

- RNG matches the mulberry32 reference values.
- Difficulty only gets harder, and holds at the caps.
- Passability over 200 seeds: walls followable, every hole fits the player and is reachable, food is on the path.
- The world is identical however often it's extended or pruned.
- Replay matches a live game. With no input, the player dies within 30 s.
- `step` never mutates its input. Food rules: whole, junk, out of reach, backed up.
- `purity.test.ts`: no banned maths and no outside imports in `src/domain`.
