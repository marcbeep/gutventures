import type { Death, GameState } from '../domain/constants';
import { BULK_MAX } from '../domain/fibre';
import { score } from '../domain/game';
import { FLUSH_FOR, whereInGut, type Goal } from './content';
import { FoodRule } from './Tutorial';

/** What the overlays show of the run: refreshed every 100 ms while playing, on junk, and once at the end. */
export type HudState = { score: number; bulk: number; distance: number; death: Death | null };

export const hudOf = (s: GameState): HudState => ({ score: score(s), bulk: s.bulk, distance: s.distance, death: s.death });
export const NEW_HUD: HudState = { score: 0, bulk: BULK_MAX, distance: 0, death: null };

/** Points a passed goal is celebrated for (≈2 s of play), before its badge goes for good. */
const PASSED_FOR = 50;

/**
 * Score, the goal to beat and the fibre meter, then where in the gut. A new `junkEaten` replays the meter's red flash.
 * `goal`: from the player's standing; without one (unranked or offline), the device `best` is the target.
 */
export function Hud({
  hud,
  goal,
  best,
  junkEaten,
  showRule,
}: {
  hud: HudState;
  goal: Goal | null;
  best: number;
  junkEaten: number;
  showRule: boolean;
}) {
  const place = whereInGut(hud.distance);
  const past = goal ? hud.score - goal.beat : 0;
  return (
    <>
      {/* The meter gets its own row; short screens fit everything on one. */}
      <div className="flex w-full flex-wrap items-center justify-center gap-2 short:gap-1.5">
        <div className="score-badge px-4 py-1 text-lg tabular-nums short:px-3 short:py-0.5 short:text-base">{hud.score}</div>
        {goal
          ? past <= 0 && (
              <div className="score-badge bg-cream! min-w-0 px-4 py-1 text-lg tabular-nums short:px-3 short:py-0.5 short:text-base">
                {/* Long names truncate so the row fits a 320px screen. */}
                <span className="max-w-36 truncate short:max-w-24">{goal.badge}</span>
                <span>{goal.beat}</span>
              </div>
            )
          : best > 0 && (
              <div className="score-badge bg-cream! px-4 py-1 text-lg tabular-nums short:px-3 short:py-0.5 short:text-base">
                BEST {best}
              </div>
            )}
        <div className="flex basis-full justify-center short:basis-auto">
          <FibreMeter key={junkEaten} bulk={hud.bulk} hurt={junkEaten > 0} />
        </div>
      </div>
      {/* Short screens: at the bottom, over tunnel the poo has already passed. */}
      <div className="score-badge bg-cream! mt-2 px-3 py-0.5 text-sm short:order-last short:mt-auto">
        {place.lap > 0 && `Meal ${place.lap + 1} · `}
        {place.section}
      </div>
      {place.lap > 0 && place.into < FLUSH_FOR && (
        <div className="card-bold mt-12 px-6 py-3 text-3xl font-black tracking-tight uppercase short:mt-6 short:px-4 short:py-2 short:text-xl">
          Flushed! 🚽
        </div>
      )}
      {goal && past > 0 && past <= PASSED_FOR && (
        <div className="card-bold mt-12 px-6 py-3 text-center text-3xl font-black tracking-tight text-balance uppercase short:mt-6 short:px-4 short:py-2 short:text-xl">
          {goal.passed}
        </div>
      )}
      {showRule && (
        <div className="card-bold mt-12 px-5 py-3 text-center text-xl font-black short:mt-6 short:text-lg">
          <FoodRule />
        </div>
      )}
    </>
  );
}

/** Coral once fibre runs low; `hurt` flashes it red. */
function FibreMeter({ bulk, hurt }: { bulk: number; hurt: boolean }) {
  const pct = (Math.max(0, bulk) / BULK_MAX) * 100;
  return (
    <div
      className={`score-badge bg-cream! w-44 gap-2 px-2 py-1 short:w-28 short:py-0.5 ${hurt ? 'motion-safe:animate-hurt' : ''}`}
      role="meter"
      aria-label="Fibre"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
    >
      <span aria-hidden>🥦</span>
      <div className="h-3 flex-1 overflow-hidden rounded-full border-2 border-ink bg-cream">
        <div
          className={`h-full ${pct < 30 ? 'bg-coral' : 'bg-green'} ${hurt ? 'animate-hurt-fill' : ''}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
