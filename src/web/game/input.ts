import type { Dir } from '../../domain/constants';

/** `usedKeys`: a steering key was pressed since the page loaded. */
export type Input = { dir(): Dir; usedKeys(): boolean; clear(): void; dispose(): void };

const KEY_SIDE: Record<string, -1 | 1> = { ArrowLeft: -1, a: -1, A: -1, ArrowRight: 1, d: 1, D: 1 };

/**
 * Hold the left or right half of `target` (or ←/→, A/D) to steer. Both sides held cancel out.
 * Only pointers that went down on `target` count, so a hovering mouse never steers.
 * Only real input steers: events a script dispatches (`isTrusted` false) are ignored.
 */
export function createInput(target: HTMLElement): Input {
  const pointers = new Map<number, -1 | 1>();
  const keys = new Set<-1 | 1>();
  let keyed = false;

  const sideOf = (e: PointerEvent): -1 | 1 => {
    const r = target.getBoundingClientRect();
    return e.clientX < r.left + r.width / 2 ? -1 : 1;
  };
  const onDown = (e: PointerEvent) => {
    if (!e.isTrusted) return;
    target.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, sideOf(e));
  };
  const onMove = (e: PointerEvent) => {
    if (e.isTrusted && pointers.has(e.pointerId)) pointers.set(e.pointerId, sideOf(e));
  };
  const onUp = (e: PointerEvent) => pointers.delete(e.pointerId);
  const onKeyDown = (e: KeyboardEvent) => {
    const side = KEY_SIDE[e.key];
    if (side === undefined || !e.isTrusted) return;
    if (e.target instanceof HTMLInputElement) return; // typing, not steering
    if (e.key.startsWith('Arrow')) e.preventDefault();
    keys.add(side);
    keyed = true;
  };
  const onKeyUp = (e: KeyboardEvent) => {
    const side = KEY_SIDE[e.key];
    if (side !== undefined) keys.delete(side);
  };
  const clear = () => {
    pointers.clear();
    keys.clear();
  };
  const onVisibility = () => {
    if (document.hidden) clear();
  };
  const onContextMenu = (e: Event) => e.preventDefault();
  // iOS ignores user-select for a double tap (and hold): it still raises the text-selection loupe.
  // Cancelling the touch stops every such gesture; pointer events still fire.
  const onTouchStart = (e: TouchEvent) => e.preventDefault();

  target.addEventListener('pointerdown', onDown);
  target.addEventListener('pointermove', onMove);
  target.addEventListener('pointerup', onUp);
  target.addEventListener('pointercancel', onUp);
  target.addEventListener('lostpointercapture', onUp);
  target.addEventListener('contextmenu', onContextMenu);
  target.addEventListener('touchstart', onTouchStart, { passive: false });
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', clear);
  document.addEventListener('visibilitychange', onVisibility);

  return {
    dir() {
      let left = keys.has(-1);
      let right = keys.has(1);
      for (const side of pointers.values()) {
        if (side === -1) left = true;
        else right = true;
      }
      return ((right ? 1 : 0) - (left ? 1 : 0)) as Dir;
    },
    usedKeys: () => keyed,
    clear,
    dispose() {
      target.removeEventListener('pointerdown', onDown);
      target.removeEventListener('pointermove', onMove);
      target.removeEventListener('pointerup', onUp);
      target.removeEventListener('pointercancel', onUp);
      target.removeEventListener('lostpointercapture', onUp);
      target.removeEventListener('contextmenu', onContextMenu);
      target.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clear);
      document.removeEventListener('visibilitychange', onVisibility);
    },
  };
}
