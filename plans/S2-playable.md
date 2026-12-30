# S2: Playable

The engine on a canvas, playable on a phone. Local seed, nothing saved yet.

## How

- **Session** (`game/loop.ts`): a plain object in a React ref holding the seed, the current and previous state, and the moves. Before each step, a move is recorded, but only if the direction changed.
- **Loop:**
  - Driven by `requestAnimationFrame`, ticking at a fixed 60 Hz. Each frame is drawn between the previous and current state, so scrolling stays smooth on 90/120 Hz screens.
  - After a stall, at most 5 ticks catch up; the rest are dropped.
  - Pauses while the tab is hidden or a phone is sideways. Paused time never turns into ticks.
- **Input** (`game/input.ts`):
  - Each finger counts for the half of the screen it's on. Arrows or A/D on desktop. Both sides held = 0.
  - Everything is released on blur and when the tab is hidden.
  - Cancels `touchstart` so iOS never shows the text-selection loupe.
- **Render** (`game/render.ts`):
  - The 360×640 view is fitted and centred. Wider or taller screens just see more of the world.
  - Pixel density is capped at 2×.
  - Colours are read from the CSS tokens, so the canvas and the UI always match.
  - Draw order: floor bands, folds, walls, food, poo.
- **Food sprites** (`game/food.ts`): data, not images. Each is a list of SVG paths with palette colours, turned into `Path2D` once. `pickup.look` picks the sprite.
- **Screens:**
  - Ready, Playing and Over are React overlays on top of the canvas.
  - The HUD updates at most every 100 ms; React never renders per frame.
  - Leaving Over needs the button, Enter or Space, so a finger still down from the crash can't skip it.
- **Gut map** (`content.ts`): section names and lengths live in the web, worked out from distance. The domain stays free of copy.
- **Feel:**
  - On death: the poo bursts, the screen shakes and flashes, the phone vibrates.
  - Reduced motion is respected.
  - A steering hint shows until both sides have been used.
  - Your best is kept in `localStorage`.

## Tests

- A played session replays to the same result.
- Only direction changes are recorded.
- The loop carries over leftover time, and drops the backlog after a stall.
- Scrolling is even on a 90 Hz screen.

## Done when

- Played on a phone: no zoom, scroll or selection. The overlays clear the notch. Hiding the tab pauses the game.
