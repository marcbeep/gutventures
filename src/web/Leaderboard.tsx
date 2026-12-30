import { useEffect, useRef, useState, type Ref } from 'react';
import type { LeaderboardRes } from '../domain/api';
import { TIERS, standingAt, tiersMoved } from '../domain/tiers';
import { getLeaderboard } from './api';
import { LiveRuns } from './cards';
import { ago, flagOf, goalLine, goalOf, tierBadge } from './content';

type State = LeaderboardRes | 'loading' | 'error';
type Row = LeaderboardRes['board'][number];

/** Each tier's colour, by index into TIERS: its header band, and its rows' score chips (important, to beat .score-badge). */
const TIER_COLOURS = ['bg-ink! text-yellow!', 'bg-yellow!', 'bg-silver!', 'bg-coral!', 'bg-cream!'];

/** A screen over the game. Mounted only while open, so every open shows the latest runs. */
export function Leaderboard({ onClose, onEditName }: { onClose: () => void; onEditName: () => void }) {
  const [data, setData] = useState<State>('loading');
  const [attempt, setAttempt] = useState(0);
  const myRow = useRef<HTMLLIElement>(null);

  // Open on your own row, so you see who's just above and below you.
  useEffect(() => {
    myRow.current?.scrollIntoView({ block: 'center' });
  }, [data]);

  useEffect(() => {
    let live = true;
    getLeaderboard().then(
      (res) => live && setData(res),
      () => live && setData('error'),
    );
    return () => {
      live = false;
    };
  }, [attempt]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const me = typeof data === 'object' ? data.me : null;

  const retry = () => {
    setData('loading');
    setAttempt((n) => n + 1);
  };

  return (
    <div className="pointer-events-auto fixed inset-0 z-20 flex items-center justify-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="lb-title"
        className="card-bold flex max-h-[85dvh] w-[min(24rem,calc(100%-1.5rem))] flex-col gap-3 p-3 min-[360px]:p-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 id="lb-title" className="text-2xl font-black tracking-tight uppercase">
              Leaderboard
            </h2>
            {typeof data === 'object' && data.players > 0 && (
              <p className="text-sm font-semibold text-muted-foreground tabular-nums">
                {data.players} {data.players === 1 ? 'player' : 'players'}
                {data.countries > 0 && ` across ${data.countries} ${data.countries === 1 ? 'country' : 'countries'}`}
              </p>
            )}
            {typeof data === 'object' && <LiveRuns n={data.recentRuns} />}
          </div>
          <button type="button" className="chip size-10 shrink-0 justify-center p-0! text-lg" aria-label="Close" onClick={onClose}>
            ✕
          </button>
        </div>

        {data === 'loading' && <p className="text-sm font-semibold text-muted-foreground">Loading…</p>}
        {data === 'error' && (
          <div className="flex items-center gap-3">
            <p className="text-sm font-semibold text-muted-foreground">Couldn’t load.</p>
            <button type="button" className="chip" onClick={retry}>
              Retry
            </button>
          </div>
        )}

        {typeof data === 'object' && (
          <>
            {data.board.length === 0 ? (
              <p className="text-sm font-semibold text-muted-foreground">No games yet.</p>
            ) : (
              <div className="flex flex-col gap-3 overflow-y-auto">
                {TIERS.map(({ name, size }, tier) => {
                  const first = TIERS.slice(0, tier).reduce((n, t) => n + t.size, 1);
                  const rows = data.board.slice(first - 1, first - 1 + size);
                  if (rows.length === 0) return null;
                  return (
                    <section key={name} aria-label={name} className="overflow-clip rounded-md border-3 border-ink">
                      <h3
                        className={`flex items-center justify-between border-b-3 border-ink px-3 py-1 text-xs font-black tracking-wide uppercase ${TIER_COLOURS[tier]}`}
                      >
                        {name}
                        {tier > 0 && (
                          <span className="tabular-nums opacity-70">
                            {size === Infinity ? `${first}+` : `${first}–${first + size - 1}`}
                          </span>
                        )}
                      </h3>
                      <ol className="divide-y-2 divide-ink/10">
                        {rows.map((row) => (
                          <BoardRow
                            key={row.rank}
                            row={row}
                            place={row.rank - first + 1}
                            chip={TIER_COLOURS[tier]}
                            ref={row.rank === me?.rank ? myRow : undefined}
                          />
                        ))}
                      </ol>
                    </section>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* You, and changing your name: always at the bottom, whether or not you're in the list. */}
        <div className="flex flex-col gap-2 border-t-3 border-ink pt-3">
          <div className="flex items-center justify-between gap-3">
            <p className="min-w-0 truncate text-sm font-semibold tabular-nums">
              {typeof data === 'object' &&
                (me ? (
                  <>
                    {tierBadge(me.rank)} · {flagOf(me.country)}{' '}
                    <span className="lowercase">{me.name}</span>
                  </>
                ) : (
                  <span className="text-muted-foreground">Finish a game to get ranked.</span>
                ))}
            </p>
            <button type="button" className="chip shrink-0 gap-1! px-3! py-1.5!" onClick={onEditName}>
              ✏️ <span className="max-[359px]:sr-only">Name</span>
            </button>
          </div>
          {me && typeof data === 'object' && (
            <p className="text-xs font-bold tabular-nums">{goalLine(goalOf(standingAt(data.board, me.rank, me.moved, (r) => r.name)))}</p>
          )}
        </div>
      </div>
    </div>
  );
}

/** One player on the board. `place`: rank within their tier; `chip`: the tier's colour; `ref`: only on your row. */
function BoardRow({ row, place, chip, ref }: { row: Row; place: number; chip: string; ref?: Ref<HTMLLIElement> }) {
  return (
    <li ref={ref} className={`flex items-center gap-2 px-2 py-1.5 ${ref ? 'bg-yellow' : ''}`}>
      <span className="flex w-6 shrink-0 flex-col items-center text-sm leading-tight font-bold tabular-nums">
        {row.rank === 1 ? (
          <span role="img" aria-label="#1" className="text-xl leading-none">
            👑
          </span>
        ) : (
          place
        )}
        <TierMove rank={row.rank} moved={row.moved} mine={!!ref} />
      </span>
      {/* The flag sits on the avatar, so the name gets the row's width. */}
      <span className="relative shrink-0">
        <img
          src={row.avatarUrl}
          alt=""
          width={32}
          height={32}
          loading="lazy"
          className={`size-8 rounded-full border-2 border-ink ${row.active ? 'motion-safe:animate-live motion-reduce:shadow-[0_0_0_3px_var(--color-green)]' : ''}`}
        />
        <span className="absolute -right-1.5 -bottom-1 text-sm leading-none">{flagOf(row.country)}</span>
      </span>
      <span className="flex min-w-0 flex-1 flex-col pl-1">
        <span className="flex items-center gap-1 font-semibold">
          <span className="truncate lowercase">{row.name}</span>
          {row.keys && (
            <span role="img" aria-label="plays with a keyboard" title="Plays with a keyboard" className="shrink-0 text-xs">
              💻
            </span>
          )}
          {row.active && <span className="sr-only">, played recently</span>}
        </span>
        {row.setAgo !== null && (
          <span className="text-xs font-semibold text-muted-foreground">Set {ago(row.setAgo)}</span>
        )}
      </span>
      <span className={`score-badge min-w-14 shrink-0 px-2 py-0.5 text-sm tabular-nums ${chip}`}>{row.score}</span>
    </li>
  );
}

/**
 * ▲ promoted to another tier in the last 24 hours. ▼ relegated only on `mine`: shaming others doesn't motivate anyone.
 * Your own row is yellow, where green and coral don't read, so it's ink.
 */
function TierMove({ rank, moved, mine }: { rank: number; moved: number | null; mine: boolean }) {
  const tiers = tiersMoved(rank, moved);
  if (!tiers || (tiers < 0 && !mine)) return null;
  return (
    <span
      role="img"
      aria-label={tiers > 0 ? 'promoted in 24h' : 'relegated in 24h'}
      className={`text-xs font-bold ${mine ? '' : 'text-green'}`}
    >
      {tiers > 0 ? '▲' : '▼'}
    </span>
  );
}
