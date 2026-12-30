import { PLAYER_SCREEN_Y, VIEW_H, WORLD_W, type Dir } from '../domain/constants';

/** `by`: how the run was started, so how they'll likely steer. `left`/`right`: sides not yet steered. */
export type SteerHint = { by: 'touch' | 'keys'; left: boolean; right: boolean };

const STEERED_KEY = 'gut.steered';

/** The hint for a new run, or null once this device has steered both ways. */
export function hintFor(by: SteerHint['by']): SteerHint | null {
  return localStorage.getItem(STEERED_KEY) ? null : { by, left: true, right: true };
}

/** The hint after a tick steering `dir`: `h` itself if nothing changed, null once both sides are done. */
export function steered(h: SteerHint, dir: Dir): SteerHint | null {
  const side = dir < 0 ? 'left' : dir > 0 ? 'right' : null;
  if (!side || !h[side]) return h;
  const next = { ...h, [side]: false };
  if (next.left || next.right) return next;
  localStorage.setItem(STEERED_KEY, '1');
  return null;
}

/** The one rule of the game, in the player's words. Shown on the start screen, and again as the first runs start. */
export function FoodRule() {
  return (
    <>
      <span className="text-green">Eat</span> the 🥦 but <span className="text-red">Dodge</span> the 🍕!
    </>
  );
}

// The logical view is letterboxed into the screen (fitCanvas). Hints sit on the poo's line, a quarter of the
// view's width either side of the middle: on a phone, under each thumb.
const VIEW_W_CSS = `min(100vw, ${(WORLD_W / VIEW_H) * 100}dvh)`;
const VIEW_H_CSS = `min(100dvh, ${(VIEW_H / WORLD_W) * 100}vw)`;
const POO_LINE = `calc(50% + ${PLAYER_SCREEN_Y / VIEW_H - 0.5} * ${VIEW_H_CSS})`;

/** Pulsing "hold" markers, the two sides taking turns. Touch: a thumb over each half of the screen, the half lit. Keys: ← and →. */
export function SteerHintOverlay({ hint }: { hint: SteerHint }) {
  return (
    <div className="pointer-events-none absolute inset-0">
      <p className="sr-only">
        {hint.by === 'touch' ? 'Hold the left or right side of the screen to steer.' : 'Hold ← or → to steer.'}
      </p>
      {hint.left && <Side side="left" by={hint.by} />}
      {hint.right && <Side side="right" by={hint.by} />}
    </div>
  );
}

function Side({ side, by }: { side: 'left' | 'right'; by: SteerHint['by'] }) {
  const left = side === 'left';
  // Half a pulse out of step, so the sides take turns. Inline: the `animate-*` shorthand would reset a delay class.
  const turn = left ? undefined : { animationDelay: '-800ms' };
  return (
    <div aria-hidden>
      {by === 'touch' && (
        <div
          className={`absolute inset-y-0 w-1/2 bg-cream/30 opacity-60 motion-safe:animate-glow ${left ? 'left-0' : 'right-0'}`}
          style={turn}
        />
      )}
      <div
        className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-2"
        style={{ left: `calc(50% ${left ? '-' : '+'} 0.25 * ${VIEW_W_CSS})`, top: POO_LINE }}
      >
        <div
          className={`relative grid size-14 place-items-center overflow-hidden border-3 border-ink bg-cream text-3xl font-black motion-safe:animate-press ${by === 'touch' ? 'rounded-full' : 'rounded-sm'}`}
          style={turn}
        >
          <span className="absolute inset-0 bg-yellow motion-safe:animate-glow" style={turn} />
          <span className="relative">{by === 'touch' ? '👆' : left ? '←' : '→'}</span>
        </div>
        <span className="score-badge bg-cream! px-3 py-0.5 text-xs font-black tracking-wide uppercase">Hold</span>
      </div>
    </div>
  );
}
