import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { Standing, StartRunRes } from '../domain/api';
import { MAX_TICKS, PLAYER_SCREEN_Y } from '../domain/constants';
import { canRevive, score } from '../domain/game';
import { beginRun, finishRun, startRun } from './api';
import { Countdown, OfferCard, OverCard, ReadyCard, TurnPhone, type Result } from './cards';
import { bestHeadline, ENDINGS, goalOf, LAP, REVIVE_HEADLINE, reviveShare } from './content';
import { createInput, type Input } from './game/input';
import { isSideways, newSession, onSidewaysChange, reviveSession, runLoop, tickSession, type Session } from './game/loop';
import { BURST_MS, createBurst, type Burst } from './game/particles';
import { fitCanvas, readPalette, render, type Palette } from './game/render';
import { CARD_DELAY_MS, useCardKeys, useCountdown } from './hooks';
import { Hud, hudOf, NEW_HUD } from './Hud';
import { Leaderboard } from './Leaderboard';
import { music } from './music';
import { NameCard } from './NameCard';
import { canShare, canShareImage, share } from './share';
import { shareImage, type ShareCard, type SharePicture } from './shareImage';
import { isMuted, onMuteChange, setMuted, sfx } from './sound';
import { hintFor, steered, SteerHintOverlay, type SteerHint } from './Tutorial';

/** At most one popup over the game. */
type Modal = 'leaderboard' | 'name' | null;
/** offer: died with a revive earned, deciding whether to share for it. resume: revived, counting back into play. */
type Phase = 'ready' | 'playing' | 'offer' | 'resume' | 'over';

// Used until the server's seed arrives, and when the API is unreachable (the run plays, unsaved).
const localSeed = () => Math.floor(Math.random() * 2 ** 31);

// Personal best on this device. Read from localStorage, not state, so closures never see a stale value.
const BEST_KEY = 'gut.best';
const storedBest = () => Number(localStorage.getItem(BEST_KEY)) || 0;

/** Seconds to take up a revive (matches `--animate-drain`), then the countdown back into play. */
const OFFER_S = 7;
const RESUME_S = 3;
/** A revive is offered only on runs that reach this share of the player's best. */
const REVIVE_NEAR_BEST = 0.66;

export function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const session = useRef<Session>(null);
  session.current ??= newSession(localSeed());
  const pending = useRef<StartRunRes>(null); // the server run the next game will use, once it arrives
  const asking = useRef<Promise<StartRunRes>>(null); // the request for it; cleared when a game starts without it
  // The last run's save. The next run waits for it, so its standing counts that run.
  const finishing = useRef<Promise<void>>(null);
  const runId = useRef<string>(null); // run being played or saved; null = unsaved
  const burst = useRef<Burst>(null); // set on death: the poo is drawn as flying chunks
  const input = useRef<Input>(null);
  const paint = useRef<(alpha?: number) => void>(null);
  const palette = useRef<Palette>(null);
  // Refs, because listeners and the loop would see stale state.
  const modalRef = useRef<Modal>(null);
  const hintRef = useRef<SteerHint>(null);
  // The revive offer is undecided: a share that completes after "End run" must not revive.
  const offerOpen = useRef(false);
  const nameBack = useRef<Modal>(null); // where closing the name screen returns to

  const [phase, setPhase] = useState<Phase>('ready');
  const [hud, setHud] = useState(NEW_HUD);
  const [junkEaten, setJunkEaten] = useState(0);
  const [result, setResult] = useState<Result>({ status: 'unsaved' });
  const [beatBest, setBeatBest] = useState(false); // beat this device's best, until the server says
  const [best, setBest] = useState(storedBest);
  const [modal, setModal] = useState<Modal>(null);
  const [hint, setHint] = useState<SteerHint | null>(null);
  const [sharing, setSharing] = useState(false); // the revive's share sheet is open
  const [recentRuns, setRecentRuns] = useState(0);
  const [standing, setStanding] = useState<Standing | null>(null);
  const [players, setPlayers] = useState(0); // ranked players, as of the latest run fetched
  const [image, setImage] = useState<SharePicture | null>(null); // what the next share sends, once drawn
  const imageAsk = useRef(0); // drops an earlier picture that finishes late
  const sideways = useSyncExternalStore(onSidewaysChange, isSideways);
  const muted = useSyncExternalStore(onMuteChange, isMuted);

  const raiseBest = (n: number) => {
    const next = Math.max(storedBest(), n);
    localStorage.setItem(BEST_KEY, String(next));
    setBest(next);
  };

  /** Submits the run. Settles once the server has answered, or failed to. */
  const save = (x: Session): Promise<void> => {
    const id = runId.current;
    if (!id) {
      setResult({ status: 'unsaved' });
      return Promise.resolve();
    }
    setResult({ status: 'saving' });
    // Ignore a late response once the player has moved on to another run.
    const keys = input.current?.usedKeys();
    return finishRun(id, { ticks: x.s.tick, moves: x.moves, revive: x.revivedAt ?? undefined, keys }).then(
      (res) => {
        raiseBest(res.best);
        // The reply is the post-run standing: kept even if the player has moved on.
        setStanding(res);
        setPlayers(res.players);
        if (runId.current !== id) return;
        setResult({ status: 'saved', res });
        // A new best, as the end card shows it, brags instead.
        if (res.newBest) drawPicture({ kind: 'best', score: res.score, headline: bestHeadline(res) });
      },
      () => {
        if (runId.current === id) setResult({ status: 'unsaved' });
      },
    );
  };

  /** The run is over for good: the poo bursts, then the end card shows and the run is submitted. */
  const endRun = (x: Session) => {
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      burst.current = createBurst(x.s.x, PLAYER_SCREEN_Y, performance.now());
    }
    if (x.s.death) sfx('death');
    const final = score(x.s);
    const beat = final > storedBest();
    setBeatBest(beat);
    if (beat) setTimeout(() => sfx('best'), CARD_DELAY_MS); // with the end card's "New best!"
    raiseBest(final);
    setPhase('over');
    // Lasting the full ten minutes is no death, so there's no death picture.
    if (x.s.death) drawPicture({ kind: 'death', score: final, headline: ENDINGS[x.s.death].title.toUpperCase() });
    finishing.current = save(x);
    askForRun(); // while the end card shows, so Play again can start as soon as the save is in
  };

  /**
   * Asks for the next run once the last one's save has settled. An unplayed session takes its seed.
   */
  const askForRun = () => {
    pending.current = null;
    const ask = (asking.current = (finishing.current ?? Promise.resolve()).then(startRun));
    ask.then(
      (run) => {
        setRecentRuns(run.recentRuns);
        setStanding(run.standing);
        setPlayers(run.players);
        if (asking.current !== ask) return; // a game already started without it
        pending.current = run;
        if (session.current?.s.tick === 0) {
          session.current = newSession(run.seed);
          paint.current?.();
        }
      },
      () => {
        if (asking.current === ask) asking.current = null; // Ready asks again
      },
    );
  };

  /**
   * Draws the picture for the next share. Drawn before the tap, because the share sheet must open straight from it.
   * Until it's ready, shares send text.
   */
  const drawPicture = (card: Omit<ShareCard, 'host'>) => {
    const ask = ++imageAsk.current;
    setImage(null);
    const c = palette.current;
    if (!c || !canShareImage()) return;
    shareImage({ ...card, host: location.host }, c).then(
      (file) => imageAsk.current === ask && setImage({ kind: card.kind, file }),
      (err) => console.error('share image:', err),
    );
  };

  /** Starts a game on the server's run, or unsaved on a local seed if it hasn't arrived. */
  const begin = (by: SteerHint['by']) => {
    const run = pending.current;
    pending.current = asking.current = null;
    runId.current = run?.runId ?? null;
    // Unanswered, the run plays but isn't saved: only a begun run can finish.
    if (run) beginRun(run.runId).catch((err) => console.error('begin run:', err));
    // On Ready the session is fresh, and already on the run's seed.
    if (session.current?.s.tick !== 0) session.current = newSession(run?.seed ?? localSeed());
    ++imageAsk.current; // a picture still drawing belongs to the last game
    setImage(null);
    input.current?.clear(); // the tap or key that started the run must not steer
    hintRef.current = hintFor(by);
    setHint(hintRef.current);
    sfx('go');
    music.play();
    setPhase('playing');
  };

  const decline = () => {
    const x = session.current;
    if (!x || !offerOpen.current) return;
    offerOpen.current = false;
    endRun(x);
  };

  const shareToRevive = async () => {
    setSharing(true);
    // Any completed share counts: whether it reached anyone can't be known.
    const sent = await share(reviveShare(hud.score), image?.kind === 'revive' ? image.file : null);
    setSharing(false);
    const x = session.current;
    if (!sent || !x || !offerOpen.current) return; // dismissed: the countdown carries on
    offerOpen.current = false;
    reviveSession(x);
    setHud(hudOf(x.s));
    sfx('beep'); // the 3
    setPhase('resume');
    paint.current?.();
  };

  /** Straight into the next game; back to Ready only if its run hasn't arrived, so it isn't played unsaved. */
  const playAgain = () => {
    runId.current = null;
    burst.current = null;
    setHud(NEW_HUD);
    setJunkEaten(0);
    if (pending.current) return begin(matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys');
    session.current = newSession(localSeed());
    setPhase('ready');
    paint.current?.();
  };

  const openModal = (m: Modal) => {
    modalRef.current = m;
    setModal(m);
  };

  const editName = (from: Modal) => {
    nameBack.current = from;
    openModal('name');
  };

  // Canvas, sizing and input live for the whole page.
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d', { alpha: false }); // the gut wall covers every pixel: nothing to blend
    if (!canvas || !ctx) return;
    const c = (palette.current = readPalette(canvas));
    let view = fitCanvas(canvas);
    paint.current = (alpha = 1) => {
      const x = session.current;
      if (x) render(ctx, view, x.prev, x.s, alpha, c, burst.current, performance.now());
    };
    const resize = new ResizeObserver(() => {
      view = fitCanvas(canvas);
      paint.current?.();
    });
    resize.observe(canvas);
    input.current = createInput(canvas);
    music.preload();
    // M toggles sound on any screen, except while typing a name.
    const onKey = (e: KeyboardEvent) =>
      !(e.target instanceof HTMLInputElement) && e.key.toLowerCase() === 'm' && setMuted(!isMuted());
    window.addEventListener('keydown', onKey);
    return () => {
      resize.disconnect();
      input.current?.dispose();
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  // Ready: fetch the run in the background. A tap or key starts at once, with or without it.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (phase !== 'ready' || !canvas) return;
    if (!pending.current && !asking.current) askForRun();
    const start = (e: Event) => {
      // Keys and taps aimed at a popup (including Escape to close it) never start a run; nor does M (mute).
      if (modalRef.current || (e instanceof KeyboardEvent && (e.key === 'Escape' || e.key.toLowerCase() === 'm'))) return;
      begin(e instanceof PointerEvent && e.pointerType !== 'mouse' ? 'touch' : 'keys');
    };
    canvas.addEventListener('pointerdown', start);
    window.addEventListener('keydown', start);
    return () => {
      canvas.removeEventListener('pointerdown', start);
      window.removeEventListener('keydown', start);
    };
  }, [phase]);

  // Playing: fixed-step loop until death or the server's tick cap.
  useEffect(() => {
    const x = session.current;
    if (phase !== 'playing' || !x) return;
    let hudAt = 0;
    let lap = Math.floor(x.s.distance / LAP);
    return runLoop(
      () => {
        const dir = input.current?.dir() ?? 0;
        tickSession(x, dir);
        const h = hintRef.current;
        const next = h && steered(h, dir);
        if (next !== h) {
          hintRef.current = next;
          setHint(next);
        }
        if (x.s.bite === 'whole') sfx('eat');
        if (x.s.bite === 'junk') {
          sfx('junk');
          setHud(hudOf(x.s)); // the bar drops with the flash, not up to 100 ms later
          setJunkEaten((n) => n + 1);
          navigator.vibrate?.(30);
        }
        if (Math.floor(x.s.distance / LAP) !== lap) {
          lap = Math.floor(x.s.distance / LAP);
          sfx('flush');
        }
        if (!x.s.death && x.s.tick < MAX_TICKS) return true;

        setHud(hudOf(x.s));
        navigator.vibrate?.(40);
        music.stop();
        // While a revive is on offer the poo stays whole: the run isn't over until it's declined.
        if (x.revivedAt === null && canRevive(x.s) && score(x.s) >= storedBest() * REVIVE_NEAR_BEST && canShare()) {
          offerOpen.current = true;
          setPhase('offer');
          drawPicture({ kind: 'revive', score: score(x.s), headline: REVIVE_HEADLINE });
        } else endRun(x);
        return false;
      },
      (alpha) => {
        paint.current?.(alpha);
        const now = performance.now();
        if (now - hudAt < 100) return;
        hudAt = now;
        music.follow(x.s.distance);
        setHud(hudOf(x.s));
      },
    );
  }, [phase]);

  // Over: animate the burst until its chunks have faded.
  useEffect(() => {
    const b = burst.current;
    if (phase !== 'over' || !b) return;
    let raf = requestAnimationFrame(function frame(now) {
      paint.current?.();
      if (now - b.start < BURST_MS) raf = requestAnimationFrame(frame);
    });
    return () => cancelAnimationFrame(raf);
  }, [phase]);

  useCardKeys(phase === 'over', (e) => {
    if (modalRef.current || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault();
    playAgain();
  });

  useCardKeys(phase === 'offer' && !sharing, (e) => {
    if (e.key === 'Escape') decline();
    else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      void shareToRevive();
    }
  });

  // The offer's clock starts once its card is in, and stops while the share sheet is open.
  useCountdown({
    active: phase === 'offer',
    paused: sharing,
    from: OFFER_S,
    firstDelayMs: CARD_DELAY_MS + 1000,
    onStep: () => sfx('heartbeat'),
    onZero: decline,
  });

  const resumeLeft = useCountdown({
    active: phase === 'resume',
    from: RESUME_S,
    onStep: () => sfx('beep'),
    onZero: () => {
      sfx('go');
      music.play();
      setPhase('playing');
    },
  });

  const dead = phase === 'offer' || phase === 'over';

  return (
    <div className="relative h-full overflow-hidden">
      <canvas
        ref={canvasRef}
        className={`absolute inset-0 h-full w-full touch-none ${dead ? 'motion-safe:animate-shake' : ''}`}
      />
      {dead && <div className="animate-flash pointer-events-none absolute inset-0 bg-coral opacity-0" />}
      {phase === 'playing' && hint && <SteerHintOverlay hint={hint} />}

      {/* Hidden, not unmounted, while a popup is up, so the end card doesn't replay its entrance. */}
      <div
        aria-hidden={modal !== null}
        className={`pointer-events-none absolute inset-0 flex flex-col items-center p-[max(1rem,env(safe-area-inset-top))_max(1rem,env(safe-area-inset-right))_max(1rem,env(safe-area-inset-bottom))_max(1rem,env(safe-area-inset-left))] ${modal ? 'opacity-0' : ''}`}
      >
        {(phase === 'playing' || phase === 'resume') && (
          <Hud
            hud={hud}
            goal={standing && goalOf(standing)}
            best={best}
            junkEaten={junkEaten}
            showRule={phase === 'playing' && hint !== null}
          />
        )}
        {phase === 'resume' && <Countdown left={resumeLeft} />}
        {phase === 'offer' && (
          <OfferCard score={hud.score} best={best} sharing={sharing} onShare={shareToRevive} onDecline={decline} />
        )}
        {phase === 'ready' && (
          <ReadyCard
            best={best}
            standing={standing}
            players={players}
            recentRuns={recentRuns}
            muted={muted}
            onLeaderboard={() => openModal('leaderboard')}
            onName={() => editName(null)}
            onMute={() => setMuted(!muted)}
          />
        )}
        {phase === 'over' && (
          <OverCard
            hud={hud}
            result={result}
            best={best}
            beatBest={beatBest}
            image={image}
            onPlayAgain={playAgain}
            onLeaderboard={() => openModal('leaderboard')}
          />
        )}
      </div>

      {modal === 'leaderboard' && (
        <Leaderboard onClose={() => openModal(null)} onEditName={() => editName('leaderboard')} />
      )}
      {modal === 'name' && <NameCard onClose={() => openModal(nameBack.current)} />}
      {sideways && <TurnPhone paused={phase === 'playing'} />}
    </div>
  );
}
