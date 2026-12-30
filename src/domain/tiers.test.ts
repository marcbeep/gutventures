import { expect, it } from 'vitest';
import { standingAt, tierOf, tiersMoved } from './tiers';

/** A board of `n` players scoring n, n-1, … 1, named by rank. */
const boardOf = (n: number) => Array.from({ length: n }, (_, i) => ({ name: `p${i + 1}`, score: n - i }));
const byName = (r: { name: string }) => r.name;

it('splits the board into the top 10, then tiers of 20, 40 and 80, then everyone else', () => {
  expect(tierOf(10)).toEqual({ tier: 0, first: 1, place: 10 });
  expect(tierOf(11)).toEqual({ tier: 1, first: 11, place: 1 });
  expect(tierOf(30)).toEqual({ tier: 1, first: 11, place: 20 });
  expect(tierOf(31)).toEqual({ tier: 2, first: 31, place: 1 });
  expect(tierOf(150)).toEqual({ tier: 3, first: 71, place: 80 });
  expect(tierOf(1000)).toEqual({ tier: 4, first: 151, place: 850 });
});

it('counts tiers crossed in the last 24 hours, not places', () => {
  expect(tiersMoved(172, -72)).toBe(-1); // #100 in Bronze, now in Rookies
  expect(tiersMoved(32, -22)).toBe(-2); // #10 in the top 10, past Gold into Silver
  expect(tiersMoved(11, 19)).toBe(0); // #30 to #11: still Gold
  expect(tiersMoved(10, 1)).toBe(1); // #11 into the top 10
  expect(tiersMoved(50, null)).toBe(0); // new on the board
});

it('gives #1 nobody to pass and no tier to reach', () => {
  expect(standingAt(boardOf(3), 1, null, byName)).toEqual({ rank: 1, best: 3, above: null, tierGoal: null, moved: null });
});

it('gives the top 10 no tier to reach, only the player above', () => {
  expect(standingAt(boardOf(20), 5, null, byName)).toMatchObject({ above: { name: 'p4', score: 17, places: 1 }, tierGoal: null });
});

it('aims a rookie at the last place in Bronze', () => {
  expect(standingAt(boardOf(200), 151, null, byName)).toMatchObject({
    best: 50,
    above: { name: 'p150', score: 51, places: 1 },
    tierGoal: { name: 'p150', score: 51 },
  });
});

it('counts every player tied on the score above as a place', () => {
  const board = [
    { name: 'a', score: 9 },
    { name: 'b', score: 5 },
    { name: 'c', score: 5 },
    { name: 'd', score: 5 },
    { name: 'e', score: 2 },
  ];
  expect(standingAt(board, 5, null, byName).above).toEqual({ name: 'd', score: 5, places: 3 });
});

it('passes on the places moved', () => {
  expect(standingAt(boardOf(3), 2, -1, byName).moved).toBe(-1);
});
