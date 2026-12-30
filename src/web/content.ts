import type { FinishRes, Standing } from '../domain/api';
import type { Death } from '../domain/constants';
import { TIERS, tierOf, tiersMoved } from '../domain/tiers';
import type { ShareLink } from '../server/app';

/** Words and numbers the game shows, kept apart from game code so they can be edited without reading it. */

/** The gut in travel order, lengths in world units. Real order, game-friendly proportions. */
const SECTIONS: [name: string, length: number][] = [
  ['Stomach', 800],
  ['Duodenum', 600],
  ['Jejunum', 1400],
  ['Ileum', 1400],
  ['Caecum', 400],
  ['Ascending colon', 800],
  ['Transverse colon', 1000],
  ['Descending colon', 700],
  ['Sigmoid colon', 600],
  ['Rectum', 300],
];
/** One trip through the gut: 8,000 units, score 800, about 34 s. */
export const LAP = SECTIONS.reduce((sum, [, length]) => sum + length, 0);
/** How far into a new lap the FLUSHED banner shows. */
export const FLUSH_FOR = 600;

/** Where `distance` falls in the looping gut: the section, laps completed, and units into this lap. */
export function whereInGut(distance: number): { section: string; lap: number; into: number } {
  const lap = Math.floor(distance / LAP);
  const into = distance - lap * LAP;
  let left = into;
  for (const [section, length] of SECTIONS) {
    if (left < length) return { section, lap, into };
    left -= length;
  }
  return { section: SECTIONS[SECTIONS.length - 1][0], lap, into };
}

/** End card by how the run ended; `timeout` is the 10-minute run cap. */
export const ENDINGS: Record<Death | 'timeout', { title: string; line: string }> = {
  wall: { title: 'Oh sh*t!', line: 'Hit the gut wall in the' },
  fold: { title: 'Oh sh*t!', line: 'Clipped a fold in the' },
  'backed-up': { title: 'Backed up!', line: 'Ran out of fibre in the' },
  timeout: { title: 'Time’s up!', line: 'Lasted the full ten minutes, ending in the' },
};

/** How the run ended, for share messages: "before getting backed up in the ileum on meal 2". */
const FATES: Record<Death, string> = { wall: 'hitting the gut wall', fold: 'clipping a fold', 'backed-up': 'getting backed up' };

/** A share message and its short link (the server's `SHARE_LINKS`), so Umami reports which message brought a visitor. */
export type Share = { text: string; link: ShareLink };

/** Ranks worth bragging about in a share. */
const TOP_RANK = 10;

/** The end card's share: a top rank, else a new best, else how the run ended. */
export function gameOverShare(run: {
  score: number;
  end: Death | 'timeout';
  section: string;
  lap: number;
  rank: number | null;
  best: boolean;
}): Share {
  const n = num(run.score);
  if (run.rank !== null && run.rank <= TOP_RANK) {
    return { text: `💩 i'm #${run.rank} on the gutventures leaderboard with ${n}, can u beat it?`, link: 'r' };
  }
  const fate =
    run.end === 'timeout'
      ? 'and lasted the full 10 mins'
      : `before ${FATES[run.end]} in the ${run.section.toLowerCase()}${run.lap > 0 ? ` on meal ${run.lap + 1}` : ''}`;
  const text = `i got ${n} in gutventures ${fate}, can u beat it?`;
  if (run.best) return { text: `💩 new best! ${text}`, link: 'b' };
  return { text: `💩 ${text}`, link: 'd' };
}

/** The revive offer's share: the run carries on after it. */
export function reviveShare(score: number): Share {
  return { text: `💩 i'm on ${num(score)} in gutventures and still going, how far can u get?`, link: 'g' };
}

/** The revive's picture: the poo as an angel. */
export const REVIVE_HEADLINE = 'SECOND LIFE';

/** A tier in a sentence: "reach gold", "promoted to the top 10". */
const tierName = (tier: number) => (tier === 0 ? 'the top 10' : TIERS[tier].name.toLowerCase());

/** A number in a sentence: "Hit 1,086". */
export const num = (n: number) => n.toLocaleString('en');

/** A board rank as a label: "Bronze #12", or just "Rookies", where a place means little. */
export function tierBadge(rank: number): string {
  const { tier, place } = tierOf(rank);
  return tier === TIERS.length - 1 ? TIERS[tier].name : `${TIERS[tier].name} #${place}`;
}

/** A first visit's invitation. */
export const landLine = (players: number) => `${num(players)} players. Where do you land?`;

/** The next tier beats the next player as the goal once it's within this share of your best. */
const REACH = 0.1;
/** A run that missed its goal says how close it came within this share of the goal's score… */
const NEAR = 0.1;
/** …capped at about 6 s of play, so a big score's miss isn't "close" by hundreds of points. */
const NEAR_MAX = 150;

/**
 * The one thing to beat next. `beat`: the board score to pass (ties go to whoever got there first: hit beat + 1);
 * `aim`: what passing it wins; `badge`: its HUD label; `passed`: the HUD flash once the run passes it.
 */
export type Goal = { beat: number; aim: string; badge: string; passed: string };

/**
 * #1 chases its own record; a tier lost in 24 h is won back; the top of a tier, or a tier within reach, aims at the
 * tier above; else the next player up, counting everyone tied with them.
 */
export function goalOf({ rank, best, above, tierGoal, moved }: Standing): Goal {
  if (!above) return { beat: best, aim: 'beat your record', badge: 'BEST', passed: 'New best!' };
  const { tier, place } = tierOf(rank);
  if (tier > 0) {
    const up = tierName(tier - 1);
    const badge = TIERS[tier - 1].name.toUpperCase();
    if (tiersMoved(rank, moved) === -1 && tierGoal) {
      return { beat: tierGoal.score, aim: `win back ${up}`, badge, passed: `Back in ${up}!` };
    }
    if (place === 1) return { beat: above.score, aim: `reach ${up}`, badge, passed: `Promoted to ${up}!` };
    if (tierGoal && tierGoal.score + 1 - best <= best * REACH) {
      return { beat: tierGoal.score, aim: `reach ${up}`, badge, passed: `Promoted to ${up}!` };
    }
  }
  const name = above.name.toLowerCase();
  if (above.places > 1) {
    const n = above.places;
    return { beat: above.score, aim: `jump ${n} places`, badge: name, passed: `Jumped ${n} places!` };
  }
  return { beat: above.score, aim: `pass ${name}`, badge: name, passed: `Passed ${name}!` };
}

/** A goal as the score to hit: "Hit 1,086 to pass groovybean28". */
export const goalLine = (g: Goal) => `Hit ${num(g.beat + 1)} to ${g.aim}`;

/** Whether a finish moved up a tier; a first run climbs out of Rookies. */
function climbed({ rank, was }: FinishRes): boolean {
  return tierOf(rank).tier < (was !== null ? tierOf(was).tier : TIERS.length - 1);
}

/** What a new best won on the board: the top spot, a promotion, or players passed. Null when it moved nothing. */
function cheerFor(res: FinishRes): string | null {
  const { rank, was, players } = res;
  if (rank === 1) return was === 1 ? 'Extended your lead!' : 'You’re #1! 👑';
  if (climbed(res)) return `Promoted to ${tierName(tierOf(rank).tier)}!`;
  const passed = (was ?? players) - rank; // a first run passes everyone below it
  return passed > 0 ? `Passed ${num(passed)} ${passed === 1 ? 'player' : 'players'}!` : null;
}

/** The end card's lines: what a new best won, then the next goal, or how close the run came to it. */
export function runLines(res: FinishRes): { cheer: string | null; goal: string } {
  const g = goalOf(res);
  if (res.newBest) return { cheer: cheerFor(res), goal: goalLine(g) };
  const short = g.beat + 1 - res.score;
  if (short <= Math.min(NEAR * (g.beat + 1), NEAR_MAX)) return { cheer: null, goal: `So close! ${num(short)} more to ${g.aim}` };
  return { cheer: null, goal: goalLine(g) };
}

/** A new best into the top 10 or up a tier: worth putting Share first. */
export const bragWorthy = (res: FinishRes) => res.newBest && (res.rank <= TOP_RANK || climbed(res));

/** Medals for a climb into Gold, Silver, Bronze (indexed by tier - 1). */
const MEDALS = ['🥇', '🥈', '🥉'];

/** A new best's picture headline: the top-10 rank, a medal, else NEW BEST!. */
export function bestHeadline(res: FinishRes): string {
  const { rank, players } = res;
  if (rank <= TOP_RANK) return rank === 1 ? `👑 #1 OF ${num(players)}` : `#${rank} OF ${num(players)}`;
  const { tier } = tierOf(rank);
  if (climbed(res)) return `${MEDALS[tier - 1]} ${TIERS[tier].name.toUpperCase()}!`;
  return 'NEW BEST!';
}

/** The caption sent with a new best's picture: chats show it, so the link can be tapped. */
export function bestShare(res: FinishRes): Share {
  if (res.rank <= TOP_RANK) return { text: `${bestHeadline(res).toLowerCase()} 💩`, link: 'r' };
  if (climbed(res)) return { text: `promoted to ${tierName(tierOf(res.rank).tier)}! 💩`, link: 'b' };
  return { text: 'new best! 💩', link: 'b' };
}

/** How long ago a top score was set, under an hour: "just now", "4m ago". */
export const ago = (seconds: number) => (seconds < 60 ? 'just now' : `${Math.floor(seconds / 60)}m ago`);

/** A country's flag emoji from its ISO code ("GB" → 🇬🇧); 🌏 while unknown. */
export function flagOf(country: string | null): string {
  if (!country) return '🌏';
  // Each letter maps to its regional indicator symbol, A = U+1F1E6.
  return String.fromCodePoint(...[...country].map((ch) => 0x1f1e6 + ch.charCodeAt(0) - 65));
}
