import { useState, type ReactNode } from 'react';
import type { FinishRes, Standing } from '../domain/api';
import {
  bestShare,
  bragWorthy,
  ENDINGS,
  gameOverShare,
  goalLine,
  goalOf,
  landLine,
  num,
  runLines,
  tierBadge,
  whereInGut,
} from './content';
import type { HudState } from './Hud';
import { share } from './share';
import type { SharePicture } from './shareImage';
import { FoodRule } from './Tutorial';

export type Result = { status: 'saving' } | { status: 'saved'; res: FinishRes } | { status: 'unsaved' };

function Card({ enter = false, children }: { enter?: boolean; children: ReactNode }) {
  return (
    <div
      className={`card-bold m-auto flex w-[min(20rem,100%)] flex-col items-center gap-5 px-6 py-7 text-center ${enter ? 'motion-safe:animate-card-in' : ''}`}
    >
      {children}
    </div>
  );
}

/** Below this, "runs in the last 15 min" makes the game look empty rather than busy. */
const MIN_LIVE_RUNS = 3;

export function LiveRuns({ n }: { n: number }) {
  if (n < MIN_LIVE_RUNS) return null;
  return (
    <p className="flex items-center gap-2 text-sm font-bold tabular-nums">
      <span className="relative flex size-3">
        <span className="absolute size-full rounded-full bg-green motion-safe:animate-ping" />
        <span className="relative size-3 rounded-full border-2 border-ink bg-green" />
      </span>
      {n} games in the last 15 min
    </p>
  );
}

/**
 * `standing`: where the player is on the board, for their next goal; null while unranked or not yet fetched.
 * `players`: ranked players, to invite a first-timer onto the board.
 */
export function ReadyCard({
  best,
  standing,
  players,
  recentRuns,
  muted,
  onLeaderboard,
  onName,
  onMute,
}: {
  best: number;
  standing: Standing | null;
  players: number;
  recentRuns: number;
  muted: boolean;
  onLeaderboard: () => void;
  onName: () => void;
  onMute: () => void;
}) {
  // One goal, then where they stand. The server's best, once known: localStorage is per browser.
  const status = standing ? (
    <>
      <p>{goalLine(goalOf(standing))}</p>
      <span className="text-muted-foreground">
        {tierBadge(standing.rank)} · Best {num(standing.best)}
      </span>
    </>
  ) : best > 0 ? (
    <span className="text-muted-foreground">Best {num(best)}</span>
  ) : players > 0 ? (
    <span className="text-muted-foreground">{landLine(players)}</span>
  ) : null;
  return (
    <Card>
      <h1 className="text-5xl leading-[0.85] font-black tracking-tighter uppercase">
        Gut
        <br />
        ventures
      </h1>
      <p className="text-xl leading-snug font-black text-balance">
        <FoodRule />
      </p>
      <div className="flex w-full flex-col items-center gap-3">
        <LiveRuns n={recentRuns} />
        <span className="chip chip-active w-full justify-center py-3! text-base!">Tap to start</span>
        <div className="grid w-full grid-cols-[1fr_auto_auto] gap-2 text-sm font-bold">
          <button type="button" className="chip pointer-events-auto justify-center py-1.5!" onClick={onLeaderboard}>
            Leaderboard
          </button>
          <button
            type="button"
            className="chip pointer-events-auto px-3! py-1.5!"
            aria-label="Your name"
            title="Your name"
            onClick={onName}
          >
            ✏️
          </button>
          <button
            type="button"
            className="chip pointer-events-auto px-3! py-1.5!"
            aria-label="Sound"
            aria-pressed={!muted}
            title="Sound (M)"
            onClick={onMute}
          >
            {muted ? '🔇' : '🔊'}
          </button>
        </div>
        {status && (
          <div className="flex flex-col items-center gap-0.5 text-sm font-bold text-balance tabular-nums">{status}</div>
        )}
      </div>
    </Card>
  );
}

/** The revive offer. `best` is still the best before this run. */
export function OfferCard({
  score,
  best,
  sharing,
  onShare,
  onDecline,
}: {
  score: number;
  best: number;
  sharing: boolean;
  onShare: () => void;
  onDecline: () => void;
}) {
  const gap = best - score;
  const stake = gap < 1 ? 'You’re on a new best!' : `${num(gap)} point${gap === 1 ? '' : 's'} from your best!`;
  return (
    <Card enter>
      <div className="flex flex-col items-center gap-1">
        <span aria-hidden className="text-4xl">
          ❤️‍🩹
        </span>
        <h2 className="text-4xl leading-none font-black tracking-tight uppercase">Continue?</h2>
      </div>
      <p className="text-base font-bold text-balance tabular-nums">{stake}</p>
      <div className="flex w-full flex-col gap-3">
        <button
          type="button"
          className="chip chip-active pointer-events-auto relative w-full justify-center overflow-hidden bg-ink! py-4! text-lg!"
          disabled={sharing}
          onClick={onShare}
        >
          {/* The green drains away as the offer runs out. */}
          <span
            className="absolute inset-0 origin-right animate-drain bg-green"
            style={{ animationPlayState: sharing ? 'paused' : undefined }}
          />
          <span className="relative">{'share' in navigator ? '📤 Share' : '🔗 Copy link'} &amp; keep going</span>
        </button>
        <button
          type="button"
          className="pointer-events-auto mx-auto text-sm font-bold text-muted-foreground underline underline-offset-2"
          onClick={onDecline}
        >
          End game
        </button>
      </div>
    </Card>
  );
}

/** 3, 2, 1 back into play after a revive. */
export function Countdown({ left }: { left: number }) {
  return (
    <div className="card-bold m-auto px-8 py-3 text-6xl font-black tabular-nums" aria-live="assertive">
      {left}
    </div>
  );
}

/**
 * The end card. `image`: the run's picture, shared with the text message as its caption.
 * `beatBest`: the run beat this device's best from before it, for "New best!" until the server says.
 */
export function OverCard({
  hud,
  result,
  best,
  beatBest,
  image,
  onPlayAgain,
  onLeaderboard,
}: {
  hud: HudState;
  result: Result;
  best: number;
  beatBest: boolean;
  image: SharePicture | null;
  onPlayAgain: () => void;
  onLeaderboard: () => void;
}) {
  const [copied, setCopied] = useState(false);
  // Once saved, the server's replayed score and best are the ones that count.
  const saved = result.status === 'saved' ? result.res : null;
  const score = saved ? saved.score : hud.score;
  const finalBest = saved ? saved.best : best;
  const newBest = saved ? saved.newBest : beatBest;
  const place = whereInGut(hud.distance);
  const end = hud.death ?? 'timeout';
  const { title, line } = ENDINGS[end];
  const lines = saved && runLines(saved);

  const onShare = async () => {
    const message =
      image?.kind === 'best' && saved
        ? bestShare(saved)
        : gameOverShare({ score, end, section: place.section, lap: place.lap, rank: saved?.rank ?? null, best: newBest });
    if ((await share(message, image?.file)) === 'copied') setCopied(true);
  };
  // A brag (top 10 or a new tier) puts Share first: it's the run most worth sending.
  const shareFirst = !!saved && bragWorthy(saved);
  // The longer label only fits the full-width primary button.
  const shareLabel = copied ? 'Copied!' : newBest && shareFirst ? 'Share your best' : 'Share';
  const shareAction = { label: shareLabel, onClick: onShare };
  const playAction = { label: 'Play again', onClick: onPlayAgain };
  const [primary, secondary] = shareFirst ? [shareAction, playAction] : [playAction, shareAction];

  return (
    <Card enter>
      <div className="flex flex-col items-center gap-1">
        <h2 className="text-4xl leading-none font-black tracking-tight uppercase">{title}</h2>
        <p className="text-sm font-semibold text-muted-foreground">
          {line} {place.section.toLowerCase()}
          {place.lap > 0 && `, meal ${place.lap + 1}`}.
        </p>
      </div>

      <div className="flex flex-col items-center gap-1.5">
        <div className="score-badge px-8 py-1 text-5xl tabular-nums">{score}</div>
        {newBest && <span className="text-xs font-extrabold tracking-wide text-coral uppercase">New best!</span>}
      </div>

      <div className="flex flex-col items-center gap-1">
        <div className="flex gap-8">
          <Stat label="Tier">{saved ? tierBadge(saved.rank) : result.status === 'saving' ? '…' : '–'}</Stat>
          <Stat label="Best">{finalBest}</Stat>
        </div>
        {result.status === 'unsaved' && <p className="text-xs font-semibold text-muted-foreground">Score not saved</p>}
      </div>

      {lines && (
        <div className="flex flex-col items-center gap-0.5 text-balance tabular-nums">
          {lines.cheer && <p className="text-lg font-black text-green">{lines.cheer}</p>}
          <p className="text-sm font-bold">{lines.goal}</p>
        </div>
      )}

      <div className="flex w-full flex-col gap-2">
        <button
          type="button"
          className="chip chip-active pointer-events-auto w-full justify-center py-3! text-base!"
          onClick={primary.onClick}
        >
          {primary.label}
        </button>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className="chip pointer-events-auto justify-center px-3!" onClick={secondary.onClick}>
            {secondary.label}
          </button>
          <button type="button" className="chip pointer-events-auto justify-center px-3!" onClick={onLeaderboard}>
            Leaderboard
          </button>
        </div>
      </div>
    </Card>
  );
}

function Stat({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col items-center">
      <span className="text-[0.65rem] font-extrabold tracking-wide text-muted-foreground uppercase">{label}</span>
      <span className="text-xl font-extrabold tabular-nums">{children}</span>
    </div>
  );
}

/** Covers the game, so taps never reach it, while a phone is sideways and the loop is paused. */
export function TurnPhone({ paused }: { paused: boolean }) {
  return (
    <div className="fixed inset-0 z-30 grid place-items-center bg-pink p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="turn-title"
        className="card-bold flex flex-col items-center gap-2 px-6 py-5 text-center"
      >
        <span aria-hidden className="text-4xl">
          📱
        </span>
        <h2 id="turn-title" className="text-2xl font-black tracking-tight uppercase">
          Turn your phone upright
        </h2>
        <p className="text-sm font-semibold text-muted-foreground">
          {paused ? 'Your game is paused.' : 'Gutventures plays in portrait.'}
        </p>
      </div>
    </div>
  );
}
