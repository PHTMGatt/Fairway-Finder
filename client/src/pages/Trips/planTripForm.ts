// Pure helper for the Plan Ahead form: trip-name auto-fill.

/**
 * Trip name after the selected course changes. Text the user typed is never replaced: only an
 * empty name or the untouched value we auto-filled last time is swapped for the new course name.
 */
export const nextTripName = (current: string, lastAutoName: string, courseName: string): string =>
  current === '' || current === lastAutoName ? courseName : current;
