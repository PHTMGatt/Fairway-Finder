import { describe, expect, it } from 'vitest';
import { parseRoundInput, savedPlayerHandicap, scoreDifferential, handicapSetupHint } from './handicapMath';

describe('handicap math', () => {
  it('computes the WHS score differential from rating and slope', () => {
    // (90 - 70.4) * 113 / 125 = 17.7184 -> 17.7
    expect(scoreDifferential(90, 70.4, 125)).toBe(17.7);
    // Neutral slope 113: differential is just gross - rating
    expect(scoreDifferential(80, 72, 113)).toBe(8);
  });

  it('accepts typed scorecard numbers without any course API', () => {
    expect(parseRoundInput('88', '69.8', '121')).toEqual({ ok: true, gross: 88, rating: 69.8, slope: 121 });
  });

  it('rejects missing or out-of-range values with a plain message', () => {
    expect(parseRoundInput('', '70', '120').ok).toBe(false);
    expect(parseRoundInput('90', '', '120').ok).toBe(false);
    expect(parseRoundInput('90', '70', '300').ok).toBe(false);
    const bad = parseRoundInput('90', '12', '120');
    expect(bad.ok === false && bad.message).toMatch(/scorecard/);
  });
});

describe('saved player handicap', () => {
  const players = [
    { name: 'Bryen', handicap: 12.4 },
    { name: 'Sam', handicap: null },
    { name: 'Zero', handicap: 0 },
  ];

  it('returns the stored value, including a legitimate 0', () => {
    expect(savedPlayerHandicap(players, 'Bryen')).toBe(12.4);
    expect(savedPlayerHandicap(players, 'Zero')).toBe(0);
  });

  it('returns null when nothing is saved or the player is unknown', () => {
    expect(savedPlayerHandicap(players, 'Sam')).toBeNull();
    expect(savedPlayerHandicap(players, 'Nobody')).toBeNull();
    expect(savedPlayerHandicap(undefined, 'Bryen')).toBeNull();
  });
});

import {
  HANDICAP_RANGE,
  keepTripSelection,
  noCourseMatchMessage,
  roundFieldErrors,
  savedCourseRating,
} from './handicapMath';

describe('handicap save guards (Bryen: demo round, score ~100)', () => {
  it('a normal demo round saves: 100 on the 72.1 / 128 demo course', () => {
    expect(parseRoundInput('100', '72.1', '128').ok).toBe(true);
    expect(scoreDifferential(100, 72.1, 128)).toBe(24.6);
    expect(roundFieldErrors('100', '72.1', '128')).toEqual({});
  });

  it('numbers that give a handicap the server refuses are stopped before saving', () => {
    // 200 strokes on a 55 / 55 course -> differential far above 54.
    const result = parseRoundInput('200', '55', '55');
    expect(result.ok).toBe(false);
    expect(result.ok === false && result.message).toMatch(new RegExp(`${HANDICAP_RANGE.min} to ${HANDICAP_RANGE.max}`));
    expect(roundFieldErrors('200', '55', '55').index).toMatch(/Check the score, rating and slope/);
  });

  it('puts a plain message under each bad field', () => {
    const errors = roundFieldErrors('', '100', '30');
    expect(errors.gross).toMatch(/total strokes/);
    expect(errors.rating).toMatch(/scorecard/);
    expect(errors.slope).toMatch(/113 is average/);
    expect(errors.index).toBeUndefined();
  });
});

describe('handicap page selections', () => {
  it('keeps the chosen trip across a refetch, falls back to the first when it is gone', () => {
    expect(keepTripSelection('b', ['a', 'b'])).toBe('b');
    expect(keepTripSelection('', ['a', 'b'])).toBe('a');
    expect(keepTripSelection('gone', ['a', 'b'])).toBe('a');
    expect(keepTripSelection('x', [])).toBe('');
  });

  it('uses the rating and slope saved on the trip course (the demo round has 72.1 / 128)', () => {
    expect(savedCourseRating({ courseRating: 72.1, slope: 128 })).toEqual({ rating: 72.1, slope: 128 });
    expect(savedCourseRating({ courseRating: null, slope: 128 })).toBeNull();
    expect(savedCourseRating(undefined)).toBeNull();
  });

  it('says in plain words when a course is not in the database', () => {
    expect(noCourseMatchMessage(' Fairway Finder ')).toBe(
      `We couldn't find "Fairway Finder" in the course database. That's fine: type the course rating and slope from your scorecard below.`
    );
  });
});

describe('handicapSetupHint', () => {
  it('sends a golfer with no rounds to start one', () => {
    expect(handicapSetupHint(0, 0)).toMatch(/No rounds yet/);
  });
  it('asks for a player when the round has none', () => {
    expect(handicapSetupHint(1, 0)).toMatch(/no players yet/i);
  });
  it('says nothing once a round and a player exist', () => {
    expect(handicapSetupHint(2, 3)).toBeNull();
  });
});
