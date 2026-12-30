import type { Pickup } from '../../domain/constants';
import type { Palette } from './render';

/**
 * Food sprites in the poo's style: flat palette fills, even ink outlines, drawn on a 24-unit grid
 * centred on (0, 0). Each sprite is a list of shapes painted in order: a fill colour (null = outline
 * only, for detail lines) and an SVG path; `false` as a third item skips the outline (highlights, seeds).
 * Only foods everyone reads at a glance as healthy or not. No eyes: the poo is the only character.
 */
type Shape = [fill: keyof Palette | null, d: string, outline?: false];

/** Drawn size in world units; the touch box is PICKUP_R in the domain. */
const SIZE = 30;
const LINE = 1.6; // on the 24-unit grid, a touch lighter than the poo's 1.75

function ellipse(cx: number, cy: number, rx: number, ry: number, deg = 0): string {
  const a = (deg * Math.PI) / 180;
  const dx = rx * Math.cos(a);
  const dy = rx * Math.sin(a);
  const arc = `A${rx} ${ry} ${deg} 1 0`;
  return `M${cx - dx} ${cy - dy} ${arc} ${cx + dx} ${cy + dy} ${arc} ${cx - dx} ${cy - dy}Z`;
}

const circle = (cx: number, cy: number, r: number) => ellipse(cx, cy, r, r);

/** A disc with a hole: the inner circle winds the other way, so it stays unfilled. */
function ring(cx: number, cy: number, outer: number, inner: number): string {
  const arc = `A${inner} ${inner} 0 1 1`;
  return `${circle(cx, cy, outer)} M${cx - inner} ${cy} ${arc} ${cx + inner} ${cy} ${arc} ${cx - inner} ${cy}Z`;
}

const WHOLE: Shape[][] = [
  // Broccoli
  [
    ['lime', 'M-3 1 L-4 11 Q0 12.5 4 11 L3 1 Z'],
    ['green', circle(-6, -1, 5)],
    ['green', circle(6, -1, 5)],
    ['green', circle(0, -5, 6.5)],
    ['green', circle(0, 1, 4.5)],
  ],
  // Carrot
  [
    ['green', 'M0 -5 Q-6 -9 -5 -12 Q-1 -10 0 -5 Z'],
    ['green', 'M0 -5 Q4 -11 7 -10 Q5 -6 0 -5 Z'],
    ['green', 'M0 -5 Q-1 -11 1 -12.5 Q3 -9 0 -5 Z'],
    ['coral', 'M-5.5 -5 Q0 -7.5 5.5 -5 Q4 4 0 11.5 Q-4 4 -5.5 -5 Z'],
    [null, 'M-3.5 0 L-1 0.5 M1.5 3.5 L3 3 M-2 6 L-0.5 6.5'],
  ],
  // Apple
  [
    ['red', 'M0 -5 C4 -8 11 -6 10 2 C9 9 4 11 0 9 C-4 11 -9 9 -10 2 C-11 -6 -4 -8 0 -5 Z'],
    ['cream', ellipse(-5, -1, 1.4, 2.6, 15), false],
    [null, 'M0 -5 Q0.5 -9 2 -11'],
    ['green', 'M1 -8 Q6 -12 8.5 -9 Q5 -6 1 -8 Z'],
  ],
  // Pear
  [
    ['lime', 'M0 -8 C3 -8 3 -3 5 0 C9 4 7.5 11 0 11 C-7.5 11 -9 4 -5 0 C-3 -3 -3 -8 0 -8 Z'],
    ['cream', ellipse(-4, 4, 1.4, 2.6, 15), false],
    [null, 'M0 -8 Q0 -10 1.5 -11.5'],
    ['green', 'M0.5 -9.5 Q4 -12.5 6 -10 Q3 -8.5 0.5 -9.5 Z'],
  ],
  // Banana
  [
    ['yellow', 'M-8 -9 Q-14 12 10 6 Q-4.5 2 -8 -9 Z'],
    ['poo', 'M-9.5 -11.5 L-7 -12 L-7 -8.5 L-9 -8.5 Z'],
    ['ink', circle(9.6, 6, 0.9), false],
  ],
  // Orange
  [
    ['coral', circle(0, 1.5, 10)],
    ['cream', ellipse(-4.5, -2, 1.4, 2.6, 30), false],
    ['green', 'M0 -8.5 Q4 -13 8 -10.5 Q4 -7 0 -8.5 Z'],
  ],
  // Strawberry
  [
    ['red', 'M0 11 C-8 6 -10 -2 -7 -5 C-4 -7 4 -7 7 -5 C10 -2 8 6 0 11 Z'],
    ['yellow', circle(-4, -1, 0.9), false],
    ['yellow', circle(1, -1.5, 0.9), false],
    ['yellow', circle(5, 0, 0.9), false],
    ['yellow', circle(-2, 4, 0.9), false],
    ['yellow', circle(3, 4.5, 0.9), false],
    ['yellow', circle(0, 8, 0.9), false],
    ['green', 'M-7 -5 L-5 -9.5 L-2 -6.5 L0 -10.5 L2 -6.5 L5 -9.5 L7 -5 Q0 -3 -7 -5 Z'],
  ],
  // Avocado
  [
    ['green', 'M0 -11 C5 -11 6 -4 8 1 C10 7 6 11.5 0 11.5 C-6 11.5 -10 7 -8 1 C-6 -4 -5 -11 0 -11 Z'],
    ['lime', 'M0 -8 C3.5 -8 4.5 -3 6 1 C7.5 5.5 4.5 9 0 9 C-4.5 9 -7.5 5.5 -6 1 C-4.5 -3 -3.5 -8 0 -8 Z', false],
    ['poo', circle(0, 3.5, 3.6)],
  ],
];

const JUNK: Shape[][] = [
  // Pizza slice
  [
    ['yellow', 'M-10 -7 L10 -7 L0.8 11 Q0 12 -0.8 11 Z'],
    ['red', circle(-3.5, -3, 2.4)],
    ['red', circle(3.5, -2, 2.4)],
    ['red', circle(0, 4, 2)],
    ['poo', 'M-11.5 -9.5 Q0 -13.5 11.5 -9.5 L10.5 -6 Q0 -9.5 -10.5 -6 Z'],
  ],
  // Burger
  [
    ['coral', 'M-10 5 L10 5 Q10.5 10.5 6 10.5 L-6 10.5 Q-10.5 10.5 -10 5 Z'],
    ['poo', 'M-11 0.5 L11 0.5 Q12 3 11 5.5 L-11 5.5 Q-12 3 -11 0.5 Z'],
    ['yellow', 'M-10.5 -0.5 L10.5 -0.5 L10 1.8 L4 1.8 L2 4.5 L0 1.8 L-10 1.8 Z'],
    ['green', 'M-11.5 -2.5 L11.5 -2.5 L11 0 L8 -1 L5 0.5 L2 -1 L-1 0.5 L-4 -1 L-7 0.5 L-10 -1 L-11.5 0 Z'],
    ['coral', 'M-10.5 -2 C-10.5 -8.5 -5 -11 0 -11 C5 -11 10.5 -8.5 10.5 -2 Z'],
    ['cream', ellipse(-4, -7, 1.1, 0.6, -20), false],
    ['cream', ellipse(1, -8.5, 1.1, 0.6, 10), false],
    ['cream', ellipse(5, -5.5, 1.1, 0.6, 30), false],
    ['cream', ellipse(-1, -5, 1.1, 0.6), false],
  ],
  // Doughnut
  [
    ['yellow', ring(0, 0.5, 11, 3.6)],
    ['pink', ring(0, -0.5, 9, 4.4)],
    ['blue', ellipse(-5, -4, 1.6, 0.6, 30), false],
    ['yellow', ellipse(3, -6, 1.6, 0.6, -20), false],
    ['cream', ellipse(6, 1, 1.6, 0.6, 70), false],
    ['blue', ellipse(-1, 6, 1.6, 0.6, 10), false],
    ['green', ellipse(-6, 3, 1.6, 0.6, -50), false],
  ],
  // Fizzy drink
  [
    ['yellow', 'M0.5 -9 L3.5 -14 L5.2 -13 L2.4 -9 Z'],
    ['red', 'M-7.8 -6.5 L7.8 -6.5 L5.6 11 L-5.6 11 Z'],
    ['cream', 'M-7 0 Q0 2.5 7 0 L6.5 4 Q0 6.5 -6.5 4 Z'],
    ['cream', 'M-8.5 -9.5 L8.5 -9.5 Q9 -7.5 8.3 -6.5 L-8.3 -6.5 Q-9 -7.5 -8.5 -9.5 Z'],
  ],
  // Fries
  [
    ['yellow', 'M-7 -6 L-4.5 -7 L-3 1 L-5.5 2 Z'],
    ['yellow', 'M-3 -10 L-0.5 -10 L-0.5 1 L-3 1 Z'],
    ['yellow', 'M0.5 -11.5 L3 -11.5 L3 1 L0.5 1 Z'],
    ['yellow', 'M4 -9 L6.5 -8 L5 1.5 L2.5 1 Z'],
    ['red', 'M-8.5 -1 Q0 1.5 8.5 -1 L6.5 11 L-6.5 11 Z'],
  ],
];

/** Built once: Path2D parses each SVG path string. */
const build = (sprites: Shape[][]) =>
  sprites.map((shapes) => shapes.map(([fill, d, outline]) => ({ fill, path: new Path2D(d), outline })));
const PATHS = { whole: build(WHOLE), junk: build(JUNK) };

/** Draws food `p` centred on (x, y); `p.look` picks the sprite. Leaves the transform as it found it. */
export function drawFood(ctx: CanvasRenderingContext2D, p: Pickup, x: number, y: number, c: Palette): void {
  const set = p.junk ? PATHS.junk : PATHS.whole;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(SIZE / 24, SIZE / 24);
  ctx.lineWidth = LINE;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = c.ink;
  for (const { fill, path, outline } of set[Math.floor(p.look * set.length)]) {
    if (fill) {
      ctx.fillStyle = c[fill];
      ctx.fill(path);
    }
    if (outline !== false) ctx.stroke(path);
  }
  ctx.restore();
}
