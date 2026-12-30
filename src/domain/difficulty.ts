type Difficulty = { speed: number; tunnelWidth: number; obstacleEvery: number; absorb: number };

/**
 * Linear ramps by distance, each capped where a practised player can still hold on.
 * Negative distance (behind the start line) reads as 0.
 */
export function difficulty(distance: number): Difficulty {
  const d = Math.max(0, distance);
  return {
    speed: Math.min(6, 3.5 + d / 8000), // units per tick; cap at 20,000
    tunnelWidth: Math.max(128, 224 - d / 250), // cap at 24,000
    obstacleEvery: Math.max(200, 320 - d / 100), // units between rows; cap at 12,000
    absorb: Math.min(0.22, 0.08 + d / 140_000), // fibre lost per tick; cap at 19,600
  };
}
