// Score differential math for the Handicap Tracker.
// Works from the course rating + slope printed on any scorecard, so no paid
// course-data API is required. (WHS: differential = (gross - rating) * 113 / slope.)

export const RATING_RANGE = { min: 55, max: 85 } as const;
export const SLOPE_RANGE = { min: 55, max: 155 } as const;
export const GROSS_RANGE = { min: 18, max: 200 } as const;
/** What the server accepts for a saved handicap (WHS caps the index at 54). */
export const HANDICAP_RANGE = { min: -10, max: 54 } as const;

export type RoundInputResult =
  | { ok: true; gross: number; rating: number; slope: number }
  | { ok: false; message: string };

const inRange = (value: number, range: { min: number; max: number }) =>
  Number.isFinite(value) && value >= range.min && value <= range.max;

export const parseRoundInput = (gross: string, rating: string, slope: string): RoundInputResult => {
  const g = Number.parseFloat(gross);
  const r = Number.parseFloat(rating);
  const s = Number.parseFloat(slope);

  if (!inRange(g, GROSS_RANGE)) {
    return { ok: false, message: `Enter a gross score between ${GROSS_RANGE.min} and ${GROSS_RANGE.max}.` };
  }
  if (!inRange(r, RATING_RANGE)) {
    return {
      ok: false,
      message: `Course rating should be between ${RATING_RANGE.min} and ${RATING_RANGE.max} (it's on the scorecard, e.g. 70.4).`,
    };
  }
  if (!inRange(s, SLOPE_RANGE)) {
    return {
      ok: false,
      message: `Slope should be between ${SLOPE_RANGE.min} and ${SLOPE_RANGE.max} (it's on the scorecard, e.g. 125).`,
    };
  }
  const index = scoreDifferential(g, r, s);
  if (!inRange(index, HANDICAP_RANGE)) {
    return {
      ok: false,
      message: `Those numbers give a handicap of ${index.toFixed(1)}, outside the allowed ${HANDICAP_RANGE.min} to ${HANDICAP_RANGE.max}. Check the score, rating and slope.`,
    };
  }
  return { ok: true, gross: g, rating: r, slope: s };
};

export type RoundField = 'gross' | 'rating' | 'slope';

/** One plain message per field, shown under that field before anything is sent. */
export const roundFieldErrors = (
  gross: string,
  rating: string,
  slope: string
): Partial<Record<RoundField | 'index', string>> => {
  const errors: Partial<Record<RoundField | 'index', string>> = {};
  const g = Number.parseFloat(gross);
  const r = Number.parseFloat(rating);
  const s = Number.parseFloat(slope);
  if (!inRange(g, GROSS_RANGE)) errors.gross = `Your total strokes for 18 holes, ${GROSS_RANGE.min} to ${GROSS_RANGE.max}.`;
  if (!inRange(r, RATING_RANGE)) errors.rating = `Usually about 67 to 77 (allowed ${RATING_RANGE.min} to ${RATING_RANGE.max}). It's on the scorecard next to your tee.`;
  if (!inRange(s, SLOPE_RANGE)) errors.slope = `A whole number from ${SLOPE_RANGE.min} to ${SLOPE_RANGE.max} (113 is average). It's next to the rating.`;
  if (!errors.gross && !errors.rating && !errors.slope) {
    const result = parseRoundInput(gross, rating, slope);
    if (!result.ok) errors.index = result.message;
  }
  return errors;
};

/** Rating and slope already saved on the trip's course (the demo round has fixed ones). */
export const savedCourseRating = (
  course: { courseRating?: number | null; slope?: number | null } | undefined
): { rating: number; slope: number } | null => {
  const rating = course?.courseRating;
  const slope = course?.slope;
  return typeof rating === 'number' && typeof slope === 'number' && inRange(rating, RATING_RANGE) && inRange(slope, SLOPE_RANGE)
    ? { rating, slope }
    : null;
};

/** The trip to show: keep the current one while it still exists, else the first trip. */
export const keepTripSelection = (current: string, tripIds: readonly string[]): string =>
  current && tripIds.includes(current) ? current : tripIds[0] ?? '';

export const noCourseMatchMessage = (query: string): string =>
  `We couldn't find "${query.trim()}" in the course database. That's fine: type the course rating and slope from your scorecard below.`;

/** Score differential rounded to one decimal place. */
export const scoreDifferential = (gross: number, rating: number, slope: number): number =>
  Math.round((((gross - rating) * 113) / slope) * 10) / 10;

/** The handicap already stored for a player on a trip, or null when none is saved. */
export const savedPlayerHandicap = (
  players: ReadonlyArray<{ name: string; handicap?: number | null }> | undefined,
  name: string
): number | null => {
  const value = players?.find((p) => p.name === name)?.handicap;
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
};

/** What to tell the golfer when the form has nothing to work with yet (null = ready). */
export const handicapSetupHint = (tripCount: number, playerCount: number): string | null => {
  if (tripCount === 0) return 'No rounds yet. Start a round and add your players, then come back here to save a score.';
  if (playerCount === 0) return 'This round has no players yet. Add a player on the round page first.';
  return null;
};
