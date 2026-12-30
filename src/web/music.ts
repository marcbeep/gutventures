import { difficulty } from '../domain/difficulty';
import { isSideways, onSidewaysChange } from './game/loop';
import { audioContext, isMuted, onMuteChange } from './sound';

/**
 * The arcade loop, synthesized by Tone.js: no audio files. A minor, Am–F–C–G, one bar each in 16ths:
 * a square-wave arpeggio over a triangle bass, kick on 1 and 3, snare on 2 and 4, hats on 8ths.
 * Tone is loaded after the first paint, so it never delays the start screen.
 */
const CHORDS = [
  [57, 60, 64], // Am (MIDI notes)
  [53, 57, 60], // F
  [60, 64, 67], // C
  [55, 59, 62], // G
];
const ARP = [0, 1, 2, 3, 2, 1, 0, 1, 0, 1, 2, 3, 2, 1, 2, 3]; // chord tone per 16th; 3 = the root an octave up
const BASS = [0, 0, 12, 0, 0, 0, 12, 7]; // semitones above the chord root (two octaves down), per 8th
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/** The tempo follows the scroll speed, from the starting speed to its cap. */
const BPM_MIN = 128;
const BPM_MAX = 160;
const SPEED_MIN = difficulty(0).speed;
const SPEED_MAX = difficulty(Infinity).speed;

type Track = { restart(): void; stop(): void; follow(distance: number): void; sync(): void };
let track: Promise<Track> | null = null;
let wanted = false; // a run is on, so the music should be playing unless the game is paused

const paused = () => document.hidden || isSideways();

function load(): Promise<Track> {
  return (track ??= import('tone').then((T) => {
    T.setContext(audioContext, true); // and close the context Tone made on import
    const transport = T.getTransport();
    const out = new T.Volume(-10).toDestination();
    const lead = new T.Synth({
      oscillator: { type: 'square' },
      envelope: { attack: 0.002, decay: 0.08, sustain: 0.15, release: 0.05 },
      volume: -18,
    }).connect(out);
    const bass = new T.Synth({
      oscillator: { type: 'triangle' },
      envelope: { attack: 0.005, decay: 0.1, sustain: 0.6, release: 0.05 },
      volume: -4,
    }).connect(out);
    const kick = new T.MembraneSynth({ volume: -6 }).connect(out);
    const snare = new T.NoiseSynth({ envelope: { attack: 0.001, decay: 0.12, sustain: 0 }, volume: -16 }).connect(out);
    const hats = new T.NoiseSynth({ envelope: { attack: 0.001, decay: 0.03, sustain: 0 }, volume: -24 }).connect(
      new T.Filter(7000, 'highpass').connect(out),
    );

    const steps = Array.from({ length: 64 }, (_, i) => i);
    new T.Sequence<number>(
      (time, i) => {
        const chord = CHORDS[i >> 4];
        const s = i % 16;
        const arp = ARP[s];
        lead.triggerAttackRelease(hz(arp === 3 ? chord[0] + 12 : chord[arp]), '32n', time);
        if (s % 2 === 0) bass.triggerAttackRelease(hz(chord[0] - 24 + BASS[s >> 1]), '16n', time);
        if (s % 8 === 0) kick.triggerAttackRelease('C1', '8n', time);
        if (s % 8 === 4) snare.triggerAttackRelease('16n', time);
        if (s % 2 === 0) hats.triggerAttackRelease('32n', time);
      },
      steps,
      '16n',
    ).start(0);

    const destination = T.getDestination();
    destination.mute = isMuted();
    onMuteChange(() => (destination.mute = isMuted()));

    let bpm = BPM_MIN;
    return {
      restart() {
        transport.stop(); // back to bar 1
        transport.bpm.value = bpm = BPM_MIN;
        if (!paused()) transport.start('+0.05');
      },
      stop() {
        transport.stop();
      },
      follow(distance) {
        const t = (difficulty(distance).speed - SPEED_MIN) / (SPEED_MAX - SPEED_MIN);
        const next = Math.round(BPM_MIN + (BPM_MAX - BPM_MIN) * t);
        if (next === bpm) return;
        bpm = next;
        transport.bpm.rampTo(next, 0.5);
      },
      sync() {
        if (paused()) transport.pause();
        else if (transport.state === 'paused') transport.start();
      },
    };
  }));
}

// Pauses with the game loop: tab hidden or phone sideways.
const sync = () => wanted && void track?.then((t) => t.sync());
document.addEventListener('visibilitychange', sync);
onSidewaysChange(sync);

export const music = {
  /** Downloads Tone and builds the loop ahead of the first run. */
  preload: () => void load(),
  /** From the top: a run, or a revive, starts. */
  play() {
    wanted = true;
    void load().then((t) => wanted && t.restart());
  },
  stop() {
    wanted = false;
    void track?.then((t) => t.stop());
  },
  /** Tempo for how far the run has got (it speeds up with the game). */
  follow(distance: number) {
    void track?.then((t) => t.follow(distance));
  },
};
