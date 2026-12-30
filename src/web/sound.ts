import { ZZFX, ZZFXSound } from 'zzfx';

/**
 * Sound effects, synthesized by ZzFX: no audio files. Tweak them in the designer
 * (https://killedbyapixel.github.io/ZzFX/) and paste the numbers back. Parameter order:
 * volume, randomness, frequency, attack, sustain, release, shape (0 sine, 1 triangle, 2 saw, 3 tan,
 * 4 noise, 5 square), shapeCurve, slide, deltaSlide, pitchJump, pitchJumpTime, repeatTime, noise,
 * modulation, bitCrush, delay, sustainVolume, decay, tremolo, filter.
 */
const SOUNDS = {
  eat: [0.5, 0.05, 660, 0, 0.02, 0.08, 5, 1, 0, 0, 440, 0.04], // rising two-note blip
  junk: [0.6, 0.05, 220, 0, 0.06, 0.18, 2, 1, -6, 0, 0, 0, 0, 0.3, 0, 0.1], // falling, crunchy buzz
  death: [1, 0.2, 70, 0.02, 0.2, 0.35, 2, 1, -0.5, 0, 0, 0, 0.03, 1, 0, 0.2, 0, 0.8, 0.05, 0.5, 400], // fluttering low splat
  flush: [0.8, 0, 300, 0.1, 0.5, 0.6, 4, 1, -1, 0, 0, 0, 0, 3, 0, 0, 0.1, 0.7, 0.1, 0, 1200], // noisy whoosh, sweeping down
  heartbeat: [0.8, 0, 110, 0, 0.03, 0.12, 1, 1, -1, 0, 0, 0, 0, 0, 0, 0, 0.16], // lub-dub (the delay echoes the thump), each second of a revive offer
  beep: [0.4, 0, 880, 0, 0.05, 0.05, 5], // 3, 2, 1
  go: [0.5, 0, 1320, 0, 0.12, 0.1, 5],
  best: [0.6, 0, 523, 0, 0.25, 0.3, 5, 1, 0, 0, 262, 0.07, 0.07], // two-note fanfare, repeating
} satisfies Record<string, number[]>;
type Sfx = keyof typeof SOUNDS;

/** The page's one audio context (ZzFX's). The music plays through it too, so one gesture unlocks both. */
export const audioContext = ZZFX.audioContext;

// Audio starts suspended until a gesture, and iOS only counts some events (and re-suspends after a call),
// so every gesture resumes it if it isn't running. Capture phase: the canvas cancels touchstart.
const resume = () => {
  if (audioContext.state !== 'running') void audioContext.resume();
};
for (const type of ['pointerdown', 'pointerup', 'touchend', 'keydown']) window.addEventListener(type, resume, true);

const MUTE_KEY = 'gut.muted';
let muted = localStorage.getItem(MUTE_KEY) === '1';
const muteListeners = new Set<() => void>();

export const isMuted = () => muted;
/** For useSyncExternalStore, and the music. */
export function onMuteChange(listener: () => void): () => void {
  muteListeners.add(listener);
  return () => muteListeners.delete(listener);
}
export function setMuted(m: boolean): void {
  muted = m;
  localStorage.setItem(MUTE_KEY, m ? '1' : '0');
  for (const l of muteListeners) l();
}

const built = new Map<Sfx, ZZFXSound>();

/** Plays a sound effect; built on first use. Before the first gesture it waits for the context to resume. */
export function sfx(name: Sfx): void {
  if (muted) return;
  let sound = built.get(name);
  if (!sound) built.set(name, (sound = new ZZFXSound([...SOUNDS[name]]))); // ZZFXSound edits its array
  sound.play();
}
