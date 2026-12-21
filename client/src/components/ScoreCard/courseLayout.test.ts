import { describe, expect, it } from 'vitest';
import { courseLine, formatToPar, holeLine, layoutFromTee, playerRoundSummary, rankRound } from './courseLayout';

const pars = [4, 4, 3, 5, 4, 4, 3, 4, 5, 4, 4, 3, 5, 4, 4, 3, 4, 5];
const tee = {
  tee_name: 'Blue',
  par_total: 72,
  total_yards: 6432,
  holes: pars.map((par, i) => ({ par, yardage: 300 + i * 10, handicap: i + 1 })),
};

describe('course layout from the course directory', () => {
  it('reads 18 holes of par, yardage and stroke index', () => {
    const layout = layoutFromTee(tee);
    expect(layout?.parTotal).toBe(72);
    expect(layout?.holes[2]).toEqual({ par: 3, yardage: 320, handicap: 3 });
    expect(courseLine(layout!)).toBe('Par 72 · 6,432 yd · Blue tees');
    expect(holeLine(layout!.holes[0])).toBe('Par 4 · 300 yd · Stroke index 1');
  });

  it('gives up on partial or impossible data instead of showing wrong pars', () => {
    expect(layoutFromTee(null)).toBeNull();
    expect(layoutFromTee({ ...tee, holes: tee.holes.slice(0, 9) })).toBeNull();
    expect(layoutFromTee({ ...tee, holes: tee.holes.map((h, i) => (i === 4 ? { ...h, par: 0 } : h)) })).toBeNull();
  });

  it('adds up par when the total is missing and leaves out unknown yardage', () => {
    const layout = layoutFromTee({ holes: pars.map((par) => ({ par })) });
    expect(layout?.parTotal).toBe(72);
    expect(holeLine(layout!.holes[0])).toBe('Par 4');
    expect(courseLine(layout!)).toBe('Par 72 · Default tees');
  });
});

describe('round summary', () => {
  const layout = layoutFromTee(tee);
  const score = (strokes: number[]) => Object.fromEntries(strokes.map((s, i) => [`H${i + 1}`, s]));

  it('scores against par over the holes played', () => {
    const summary = playerRoundSummary({ name: 'Bryen', score: score([3, 4, 4, 7]) }, layout);
    expect(summary).toMatchObject({ total: 18, played: 4, toPar: 2 });
    expect(summary.tally).toEqual({ under: 1, par: 1, bogey: 1, worse: 1 });
  });

  it('still totals strokes without a layout', () => {
    const summary = playerRoundSummary({ name: 'Sam', score: score([5, 5]) }, null);
    expect(summary).toMatchObject({ total: 10, played: 2, toPar: null, tally: null });
  });

  it('formats par like a leaderboard', () => {
    expect([formatToPar(0), formatToPar(3), formatToPar(-2)]).toEqual(['E', '+3', '−2']);
  });

  it('ranks complete rounds first, then the lowest total', () => {
    const ranked = rankRound([
      playerRoundSummary({ name: 'A', score: score(Array(18).fill(5)) }, layout),
      playerRoundSummary({ name: 'B', score: score(Array(9).fill(4)) }, layout),
      playerRoundSummary({ name: 'C', score: score(Array(18).fill(4)) }, layout),
    ]);
    expect(ranked.map((p) => p.name)).toEqual(['C', 'A', 'B']);
  });
});

describe('without course data', () => {
  it('shows no hole line at all', () => {
    expect(holeLine(undefined)).toBe('');
  });
});
