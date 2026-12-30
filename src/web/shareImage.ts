import { VIEW_H, WORLD_W } from '../domain/constants';
import { poo, type Palette } from './game/render';

/**
 * A share's picture: the poo, the score and a headline, on the game's pink, as a 1080×1920 PNG, the shape of
 * an Instagram story. Laid out in the game's 360×640 view units, the same shape, drawn at 3×. Each moment
 * dresses the poo for it: `best` as it is, `revive` as an angel on a cloud, `death` on crossed bones, eyes X'd.
 */
const SCALE = 3;
const LINE = 5; // outlines, heavier than the game's 3 to stand up to the big poo
const CX = WORLD_W / 2;

/**
 * Instagram covers about the top 84 and the bottom 113 units with its header and reply bar,
 * so everything sits between. The poo stands on the score badge.
 */
const POO_Y = 235;
const POO_SCALE = 5; // poo() draws a 32-unit poo; this makes it about 195 tall
const BADGE = { y: 314, h: 84 };
const HEADLINE_Y = 444;
const HOST_Y = 490;

export type ShareCard = {
  kind: 'best' | 'revive' | 'death';
  score: number;
  headline: string;
  host: string; // the address players type: "gut.marc.tt"
};

/** A drawn picture, and which moment it shows: a caption must match it. */
export type SharePicture = { kind: ShareCard['kind']; file: File };

const font = (weight: number, size: number) => `${weight} ${size}px "Inter Variable", system-ui, sans-serif`;

/** The picture as a PNG file to share. */
export async function shareImage(card: ShareCard, c: Palette): Promise<File> {
  await document.fonts.load(font(900, 40)); // a variable font: one file has every weight
  const canvas = document.createElement('canvas');
  canvas.width = WORLD_W * SCALE;
  canvas.height = VIEW_H * SCALE;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('share image: no 2D canvas');
  draw(ctx, card, c);
  // Not Promise.withResolvers: iPhones before iOS 17.4 lack it.
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('share image: the canvas made no image');
  return new File([blob], 'gutventures.png', { type: 'image/png' });
}

function draw(ctx: CanvasRenderingContext2D, card: ShareCard, c: Palette): void {
  ctx.fillStyle = c.pink;
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
  ctx.lineCap = 'round';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.letterSpacing = '-1px';
  const score = card.score.toLocaleString('en');
  ctx.font = font(900, 62);
  const badgeW = ctx.measureText(score).width + 68;

  if (card.kind === 'death') outlined(ctx, c, c.cream, (p) => [-35, 35].forEach((deg) => bone(p, deg)));
  if (card.kind === 'revive') outlined(ctx, c, c.cream, (p) => [-1, 1].forEach((side) => wing(p, side)));

  // The score's badge: a cloud in heaven, else the game's yellow pill.
  if (card.kind === 'revive') outlined(ctx, c, c.cream, (p) => cloud(p, badgeW + 20));
  else outlined(ctx, c, c.yellow, (p) => p.roundRect(CX - badgeW / 2, BADGE.y, badgeW, BADGE.h, BADGE.h / 2));
  ctx.fillStyle = c.ink;
  ctx.fillText(score, CX, BADGE.y + BADGE.h / 2 + 4);

  ctx.save();
  ctx.translate(CX, POO_Y);
  ctx.scale(POO_SCALE, POO_SCALE);
  poo(ctx, 0, 0, c, card.kind === 'death');
  ctx.restore();

  if (card.kind === 'revive') {
    // A halo over the curl: an ink ring with a yellow one inside it.
    for (const [width, color] of [[LINE * 3, c.ink], [LINE, c.yellow]] as const) {
      ctx.beginPath();
      ctx.ellipse(CX + 10, 112, 34, 9, 0, 0, 2 * Math.PI);
      ctx.lineWidth = width;
      ctx.strokeStyle = color;
      ctx.stroke();
    }
  }

  ctx.fillStyle = c.ink;
  ctx.font = font(900, 30);
  ctx.fillText(card.headline, CX, HEADLINE_Y);
  ctx.letterSpacing = '0px';
  ctx.font = font(700, 16);
  ctx.fillText(card.host, CX, HOST_Y);
}

/**
 * Fills the shapes `trace` adds as one, with a single ink outline round them all: each is stroked at twice
 * the width, then the fill covers the inner half, and the strokes where shapes overlap.
 */
function outlined(ctx: CanvasRenderingContext2D, c: Palette, fill: string, trace: (p: Path2D) => void): void {
  const p = new Path2D();
  trace(p);
  ctx.lineWidth = LINE * 2;
  ctx.strokeStyle = c.ink;
  ctx.stroke(p);
  ctx.fillStyle = fill;
  ctx.fill(p);
}

/** Adds a closed ellipse, clockwise like every other shape here, so overlapping shapes fill as one. */
function ellipse(p: Path2D, x: number, y: number, rx: number, ry: number, deg = 0): void {
  const a = (deg * Math.PI) / 180;
  p.moveTo(x + rx * Math.cos(a), y + rx * Math.sin(a));
  p.ellipse(x, y, rx, ry, a, 0, 2 * Math.PI);
}

/** A bone through the poo's middle, `deg` from level: a shaft with two knuckles at each end. */
function bone(p: Path2D, deg: number): void {
  const b = new Path2D();
  b.roundRect(-118, -8, 236, 16, 8);
  for (const x of [-118, 118]) for (const y of [-9, 9]) ellipse(b, x, y, 13, 13);
  // Crossed above the badge, so all four knuckles show however wide the score.
  p.addPath(b, new DOMMatrix().translate(CX, POO_Y - 8).rotate(deg));
}

/** A wing off the poo's back (`side` -1: left, 1: right): a shoulder, then four feathers sweeping up and out. */
function wing(p: Path2D, side: number): void {
  ellipse(p, CX + side * 66, 236, 26, 22);
  for (const [x, y, rx, ry, deg] of [
    [112, 180, 46, 13, -42],
    [120, 204, 46, 13, -28],
    [118, 227, 40, 12, -14],
    [106, 248, 30, 11, 0],
  ]) {
    ellipse(p, CX + side * x, y, rx, ry, side * deg);
  }
}

/** A cloud `w` wide under the score: a flat-bottomed body with three puffs on top. */
function cloud(p: Path2D, w: number): void {
  const { y, h } = BADGE;
  p.roundRect(CX - w / 2, y + 8, w, h - 8, (h - 8) / 2);
  for (const [dx, r] of [
    [-0.27, 26],
    [0.02, 34],
    [0.3, 24],
  ]) {
    ellipse(p, CX + dx * w, y + 18, r, r);
  }
}
