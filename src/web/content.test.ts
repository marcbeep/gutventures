import { expect, it } from 'vitest';
import type { FinishRes, Standing } from '../domain/api';
import { bestHeadline, bestShare, bragWorthy, flagOf, goalLine, goalOf, runLines, tierBadge } from './content';

it('turns a country code into its flag, and unknown into a globe', () => {
  expect(flagOf('GB')).toBe('🇬🇧');
  expect(flagOf('AZ')).toBe('🇦🇿'); // both ends of the alphabet
  expect(flagOf(null)).toBe('🌏');
});

const rival = (name: string, score: number, places = 1) => ({ name, score, places });
// #170, the 20th in Rookies; Bronze ends at #150 on 1,272.
const marc: Standing = {
  rank: 170,
  best: 1082,
  above: rival('GroovyBean28', 1085),
  tierGoal: { name: 'VelvetKombucha4', score: 1272 },
  moved: null,
};
const after = (s: Standing, score: number, was: number | null, newBest = true): FinishRes => ({
  ...s,
  score,
  was,
  players: 297,
  newBest,
});

it('sets #1 to beat their own record', () => {
  expect(goalOf({ ...marc, rank: 1, best: 13719, above: null, tierGoal: null })).toMatchObject({ beat: 13719, aim: 'beat your record' });
});

it('aims to win back a tier lost in the last day', () => {
  expect(goalOf({ ...marc, rank: 155, moved: -10 })).toMatchObject({ beat: 1272, aim: 'win back bronze', badge: 'BRONZE' });
});

it('aims the top of a tier at the tier above', () => {
  expect(goalOf({ ...marc, rank: 151, above: rival('VelvetKombucha4', 1272) })).toMatchObject({ beat: 1272, aim: 'reach bronze' });
});

it('aims at the tier above once it is within reach of your best', () => {
  expect(goalOf({ ...marc, best: 1180 })).toMatchObject({ beat: 1272, aim: 'reach bronze', passed: 'Promoted to bronze!' }); // 93 off: within 10%
});

it('counts every player tied above you as places jumped', () => {
  expect(goalOf({ ...marc, above: rival('GroovyBean28', 1085, 3) })).toMatchObject({ aim: 'jump 3 places', passed: 'Jumped 3 places!' });
});

it('otherwise names the next player up', () => {
  expect(goalOf(marc)).toEqual({ beat: 1085, aim: 'pass groovybean28', badge: 'groovybean28', passed: 'Passed groovybean28!' });
});

it('says the score to hit, one past the goal, with thousands separators', () => {
  expect(goalLine(goalOf(marc))).toBe('Hit 1,086 to pass groovybean28');
});

it('labels a rank by tier, with its place outside Rookies', () => {
  expect(tierBadge(170)).toBe('Rookies');
  expect(tierBadge(82)).toBe('Bronze #12');
  expect(tierBadge(3)).toBe('Top 10 #3');
});

it('cheers what a new best won on the board, then names the next goal', () => {
  expect(runLines(after(marc, 1082, 184))).toEqual({ cheer: 'Passed 14 players!', goal: 'Hit 1,086 to pass groovybean28' });
  expect(runLines(after(marc, 1082, 171)).cheer).toBe('Passed 1 player!');
  expect(runLines(after(marc, 1082, null)).cheer).toBe('Passed 127 players!'); // a first run: everyone below it
  expect(runLines(after({ ...marc, rank: 140, best: 1300 }, 1300, 170)).cheer).toBe('Promoted to bronze!');
  const top = { ...marc, rank: 1, best: 14000, above: null, tierGoal: null };
  expect(runLines(after(top, 14000, 2)).cheer).toBe('You’re #1! 👑');
  expect(runLines(after(top, 14000, 1)).cheer).toBe('Extended your lead!');
});

it('says how close a missed run came to the goal, or else the goal', () => {
  expect(runLines(after(marc, 1000, 170, false))).toEqual({ cheer: null, goal: 'So close! 86 more to pass groovybean28' });
  expect(runLines(after(marc, 600, 170, false))).toEqual({ cheer: null, goal: 'Hit 1,086 to pass groovybean28' });
  const high = { ...marc, best: 5600, above: rival('Sur', 5699), tierGoal: { name: 'Top', score: 9000 } };
  expect(runLines(after(high, 5560, 170, false)).goal).toBe('So close! 140 more to pass sur');
  expect(runLines(after(high, 5400, 170, false)).goal).toBe('Hit 5,700 to pass sur'); // 300: within 10% but over the cap
  expect(runLines(after(high, 5003, 170, false)).goal).toBe('Hit 5,700 to pass sur'); // 697 short
});

it('brags about a new best into the top 10 or up a tier', () => {
  expect(bragWorthy(after({ ...marc, rank: 140, best: 1300 }, 1300, 170))).toBe(true);
  expect(bragWorthy(after({ ...marc, rank: 5 }, 1082, 6))).toBe(true);
  expect(bragWorthy(after(marc, 1082, 184))).toBe(false);
  expect(bragWorthy(after({ ...marc, rank: 5 }, 1082, 5, false))).toBe(false);
});

it('headlines a new best by its top-10 rank, a medal for a promotion, else NEW BEST!', () => {
  expect(bestHeadline({ ...after({ ...marc, rank: 10 }, 1082, 12), players: 154 })).toBe('#10 OF 154');
  expect(bestHeadline({ ...after({ ...marc, rank: 1 }, 1082, 2), players: 1540 })).toBe('👑 #1 OF 1,540');
  expect(bestHeadline(after({ ...marc, rank: 25 }, 1082, 40))).toBe('🥇 GOLD!');
  expect(bestHeadline(after({ ...marc, rank: 140 }, 1082, 170))).toBe('🥉 BRONZE!');
  expect(bestHeadline(after(marc, 1082, 184))).toBe('NEW BEST!');
});

it('captions a new best with its rank link in the top 10, else the best link', () => {
  expect(bestShare({ ...after({ ...marc, rank: 3 }, 1082, 4), players: 154 })).toEqual({ text: '#3 of 154 💩', link: 'r' });
  expect(bestShare(after({ ...marc, rank: 140 }, 1082, 170))).toEqual({ text: 'promoted to bronze! 💩', link: 'b' });
  expect(bestShare(after(marc, 1082, 184))).toEqual({ text: 'new best! 💩', link: 'b' });
});
