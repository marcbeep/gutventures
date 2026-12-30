# S6: Sound

Effects and music with no audio files.

## How

- **Effects** (`sound.ts`): ZzFX, each sound a short array of numbers (eat, junk, death, flush, heartbeat, beep, go, best). Each is built on first use.
- **Music** (`music.ts`):
  - A Tone.js arcade loop: Am–F–C–G, arpeggio, bass, drums.
  - Loaded with a dynamic import after first paint, so it never delays the start screen.
  - Tempo follows scroll speed, 128 → 160 BPM.
- **One audio context**, shared by ZzFX and Tone, so one tap unlocks both. Every gesture resumes it, because iOS suspends it again.
- Music starts with a run, stops on death, and pauses with the game (tab hidden, phone sideways).
- **Mute:** the M key or 🔊, saved in `localStorage`.

## Done when

- On an iPhone: sound starts after the first tap, mute survives a reload, and music pauses when the tab is hidden.
