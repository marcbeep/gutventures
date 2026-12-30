import { PLAYER_SCREEN_Y, PLAYER_SIZE, SEG_H, VIEW_H, WORLD_W, type GameState, type Segment } from '../../domain/constants';
import { drawBurst, type Burst } from './particles';
import { drawFood } from './food';

/** Canvas transform: world units → device pixels. The 360×640 view is fitted and centred; the rest of the canvas shows more world. */
type View = [number, number, number, number, number, number];
export type Palette = {
  ink: string;
  cream: string;
  pink: string;
  yellow: string;
  green: string;
  blue: string;
  coral: string;
  poo: string;
  red: string;
  lime: string;
};

/** Reads the theme tokens (`--color-*`) so the canvas tracks the CSS theme. */
export function readPalette(el: Element): Palette {
  const css = getComputedStyle(el);
  const token = (name: string) => css.getPropertyValue(`--color-${name}`).trim();
  return {
    ink: token('ink'),
    cream: token('cream'),
    pink: token('pink'),
    yellow: token('yellow'),
    green: token('green'),
    blue: token('blue'),
    coral: token('coral'),
    poo: token('poo'),
    red: token('red'),
    lime: token('lime'),
  };
}

/** Caps pixel density: past 2× the flat art looks the same and costs more to draw. */
const MAX_DPR = 2;

/** Sizes the backing store to the CSS box at devicePixelRatio (capped at MAX_DPR) and fits the 360×640 view inside it. */
export function fitCanvas(canvas: HTMLCanvasElement): View {
  const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
  const { width, height } = canvas.getBoundingClientRect();
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  const k = Math.min(width / WORLD_W, height / VIEW_H);
  const ox = (width - WORLD_W * k) / 2;
  const oy = (height - VIEW_H * k) / 2;
  return [dpr * k, 0, 0, dpr * k, dpr * ox, dpr * oy];
}

/** The tunnel floor is painted in bands of this many world units. */
const BAND_H = 320;
const LINE = 3; // outline width in world units

/**
 * Draws one frame `alpha` (0–1) of the way from `prev` to `s`, so scrolling is even at any refresh rate.
 * With a `burst`, the poo's chunks are drawn instead of the poo.
 */
export function render(
  ctx: CanvasRenderingContext2D,
  view: View,
  prev: GameState,
  s: GameState,
  alpha: number,
  c: Palette,
  burst: Burst | null,
  now: number,
): void {
  // The gut wall is the whole background, so the canvas is full-bleed on any screen shape.
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = c.pink;
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.setTransform(...view);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const distance = prev.distance + (s.distance - prev.distance) * alpha;
  const x = prev.x + (s.x - prev.x) * alpha;
  // World y → screen y: the player sits at PLAYER_SCREEN_Y, the world ahead is above it.
  const sy = (y: number) => PLAYER_SCREEN_Y - (y - distance);
  const t = tunnel(s.segments, sy);

  // No clip (masking every frame to the tunnel was most of its cost): the bands and the folds span the
  // world's width, then the walls are painted over whatever lies outside the tunnel.
  bands(ctx, view, distance, t.top, t.bottom, sy, c);
  ctx.lineWidth = LINE;
  ctx.strokeStyle = c.ink;
  ctx.fillStyle = c.cream;
  for (const o of s.obstacles) {
    ctx.beginPath();
    ctx.roundRect(o.x, sy(o.y + o.h), o.w, o.h, o.h / 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.fillStyle = c.pink;
  ctx.fill(t.leftWall);
  ctx.fill(t.rightWall);
  ctx.stroke(t.left);
  ctx.stroke(t.right);

  for (const p of s.pickups) drawFood(ctx, p, p.x, sy(p.y), c);

  if (burst) drawBurst(ctx, burst, now, c.poo, c.ink);
  else {
    // Blinks while a revive lets it pass through walls and folds.
    if (s.ghost > 0 && Math.floor(s.ghost / 8) % 2 === 1) ctx.globalAlpha = 0.35;
    poo(ctx, x, PLAYER_SCREEN_Y, c);
    ctx.globalAlpha = 1;
  }
}

/**
 * The tunnel's two edges, through each segment's inner edge at its midpoint, and the walls beyond them out to
 * just past the world's sides. Smoother than the step-wise collision; HIT_INSET absorbs the difference.
 * `top` and `bottom` are the screen rows where the generated tunnel ends.
 */
function tunnel(segments: Segment[], sy: (y: number) => number) {
  const left = new Path2D();
  const right = new Path2D();
  const leftWall = new Path2D();
  const rightWall = new Path2D();
  const bottom = sy(segments[0].y + SEG_H / 2);
  const top = sy(segments[segments.length - 1].y + SEG_H / 2);
  leftWall.moveTo(-LINE, bottom);
  rightWall.moveTo(WORLD_W + LINE, bottom);
  for (const [i, seg] of segments.entries()) {
    const y = sy(seg.y + SEG_H / 2);
    if (i === 0) {
      left.moveTo(seg.left, y);
      right.moveTo(seg.right, y);
    } else {
      left.lineTo(seg.left, y);
      right.lineTo(seg.right, y);
    }
    leftWall.lineTo(seg.left, y);
    rightWall.lineTo(seg.right, y);
  }
  leftWall.lineTo(-LINE, top);
  rightWall.lineTo(WORLD_W + LINE, top);
  return { left, right, leftWall, rightWall, top, bottom };
}

/**
 * Colour bands across the world between screen rows `top` and `bottom` (the generated tunnel), on the visible
 * part only, with an ink line where one band meets the next.
 */
function bands(
  ctx: CanvasRenderingContext2D,
  view: View,
  distance: number,
  top: number,
  bottom: number,
  sy: (y: number) => number,
  c: Palette,
) {
  const colors = [c.yellow, c.green, c.coral, c.blue];
  // Visible world rows: the canvas may be taller than the 640-unit view.
  const [k, , , , , oy] = view;
  const fromY = distance + PLAYER_SCREEN_Y - (ctx.canvas.height - oy) / k;
  const toY = distance + PLAYER_SCREEN_Y + oy / k;

  ctx.lineWidth = LINE;
  ctx.strokeStyle = c.ink;
  for (let n = Math.floor(fromY / BAND_H); n * BAND_H < toY; n++) {
    const edge = sy(n * BAND_H); // where this band meets the one below it
    const y0 = Math.max(top, sy((n + 1) * BAND_H));
    const y1 = Math.min(bottom, edge);
    if (y1 <= y0) continue;
    ctx.fillStyle = colors[((n % colors.length) + colors.length) % colors.length];
    ctx.fillRect(0, y0, WORLD_W, y1 - y0);
    if (edge > bottom) continue;
    ctx.beginPath();
    ctx.moveTo(0, edge);
    ctx.lineTo(WORLD_W, edge);
    ctx.stroke();
  }
}

/**
 * A three-tier poo centred on (cx, cy), designed on a 24-unit grid.
 * Tiers are drawn top to bottom so each wider one overlaps the one above. `dead`: X'd-out eyes.
 */
export function poo(ctx: CanvasRenderingContext2D, cx: number, cy: number, c: Palette, dead = false) {
  const curl = new Path2D();
  curl.moveTo(-4, -8);
  curl.quadraticCurveTo(-2, -15, 4, -16);
  curl.quadraticCurveTo(2, -12, 4, -8);
  curl.closePath();
  const shapes = [curl];
  // [centre y offset, radius x, radius y], top to bottom
  for (const [dy, rx, ry] of [
    [-5, 6.5, 4.5],
    [1.5, 9.5, 5],
    [8, 12, 5],
  ]) {
    const tier = new Path2D();
    tier.ellipse(0, dy, rx, ry, 0, 0, 2 * Math.PI);
    shapes.push(tier);
  }

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(PLAYER_SIZE / 24, PLAYER_SIZE / 24);
  ctx.fillStyle = c.poo;
  ctx.strokeStyle = c.ink;
  ctx.lineWidth = 1.75;
  for (const shape of shapes) {
    ctx.fill(shape);
    ctx.stroke(shape);
  }

  ctx.lineWidth = 1;
  for (const dx of [-4, 4]) {
    if (dead) {
      ctx.beginPath();
      ctx.moveTo(dx - 1.8, 5.2);
      ctx.lineTo(dx + 1.8, 8.8);
      ctx.moveTo(dx + 1.8, 5.2);
      ctx.lineTo(dx - 1.8, 8.8);
      ctx.lineWidth = 1.2;
      ctx.lineCap = 'round';
      ctx.stroke();
      continue;
    }
    ctx.beginPath();
    ctx.arc(dx, 7, 2.3, 0, 2 * Math.PI);
    ctx.fillStyle = c.cream;
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(dx + 0.5, 7.4, 1.1, 0, 2 * Math.PI);
    ctx.fillStyle = c.ink;
    ctx.fill();
  }
  ctx.restore();
}
