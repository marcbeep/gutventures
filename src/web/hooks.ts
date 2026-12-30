import { useEffect, useState } from 'react';

/** Matches the delay in `--animate-card-in`: the death plays out before a card appears. */
export const CARD_DELAY_MS = 550;

/** Listens for keys while `active`, once the card has appeared: keys never act on a card the player can't see yet. */
export function useCardKeys(active: boolean, onKey: (e: KeyboardEvent) => void): void {
  useEffect(() => {
    if (!active) return;
    const armed = setTimeout(() => window.addEventListener('keydown', onKey), CARD_DELAY_MS);
    return () => {
      clearTimeout(armed);
      window.removeEventListener('keydown', onKey);
    };
  }, [active]);
}

/**
 * Counts down from `from` a second at a time while `active` and not `paused`: `onStep` on each step,
 * `onZero` instead of the last. Returns the seconds left; back to `from` once inactive.
 */
export function useCountdown({
  active,
  paused = false,
  from,
  firstDelayMs = 1000,
  onStep,
  onZero,
}: {
  active: boolean;
  paused?: boolean;
  from: number;
  firstDelayMs?: number;
  onStep: () => void;
  onZero: () => void;
}): number {
  const [left, setLeft] = useState(from);
  useEffect(() => {
    if (!active) {
      setLeft(from);
      return;
    }
    if (paused) return;
    const t = setTimeout(
      () => {
        if (left === 1) return onZero();
        onStep();
        setLeft(left - 1);
      },
      left === from ? firstDelayMs : 1000,
    );
    return () => clearTimeout(t);
  }, [active, paused, left]);
  return left;
}
