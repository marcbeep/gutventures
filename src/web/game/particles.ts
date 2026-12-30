/** Death effect: the poo bursts into chunks that fly out, fall and fade. Screen-space, web only. */
export const BURST_MS = 900;

type Chunk = { vx: number; vy: number; r: number; dark: boolean };
export type Burst = { x: number; y: number; start: number; chunks: Chunk[] };

const GRAVITY = 900; // world units per s²; positive is down the screen

export function createBurst(x: number, y: number, start: number): Burst {
  const chunks = Array.from({ length: 28 }, (): Chunk => {
    const angle = Math.random() * 2 * Math.PI;
    const speed = 80 + Math.random() * 220;
    return {
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 120, // bias upwards so the splat arcs before it falls
      r: 3 + Math.random() * 4.5,
      dark: Math.random() < 0.3,
    };
  });
  return { x, y, start, chunks };
}

export function drawBurst(ctx: CanvasRenderingContext2D, b: Burst, now: number, poo: string, ink: string): void {
  const t = Math.min(now - b.start, BURST_MS) / 1000;
  const life = t / (BURST_MS / 1000);
  if (life >= 1) return;
  ctx.globalAlpha = life < 0.6 ? 1 : 1 - (life - 0.6) / 0.4;
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = ink;
  for (const c of b.chunks) {
    const x = b.x + c.vx * t;
    const y = b.y + c.vy * t + 0.5 * GRAVITY * t * t;
    const r = c.r * (1 - 0.4 * life);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 2 * Math.PI);
    ctx.fillStyle = c.dark ? ink : poo;
    ctx.fill();
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}
