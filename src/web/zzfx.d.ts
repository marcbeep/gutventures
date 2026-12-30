// zzfx ships plain JS without types; this covers the part the game uses.
declare module 'zzfx' {
  export const ZZFX: { volume: number; audioContext: AudioContext };
  /** A sound built once from ZzFX parameters, then replayed from its samples. */
  export class ZZFXSound {
    constructor(params: number[]);
    play(volume?: number, pitch?: number): AudioBufferSourceNode | undefined;
  }
}
