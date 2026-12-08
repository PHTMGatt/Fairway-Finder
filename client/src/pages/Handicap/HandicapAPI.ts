// client/src/pages/Handicap/HandicapAPI.ts

import { RATING_RANGE, SLOPE_RANGE } from './handicapMath';

/**
 * Handicap calculations use live GolfCourseAPI rating/slope data through the
 * server-side Express proxy. Keeping the provider call behind `/api/golf`
 * avoids exposing the provider API key to the browser.
 */
const API_BASE = '/api/golf';

export interface CourseSummary {
  id: number | string;
  club_name: string;
  course_name: string;
  location?: { address?: string };
}

export interface TeeBox {
  tee_name: string;
  course_rating: number;
  slope_rating: number;
}

export interface CourseDetails {
  id: number | string;
  club_name: string;
  course_name: string;
  location: {
    address?: string;
    city?: string;
    state?: string;
    country?: string;
    latitude?: number;
    longitude?: number;
  };
  tees: {
    male: TeeBox[];
    female: TeeBox[];
  };
}

const isCourseSummary = (value: unknown): value is CourseSummary => {
  if (!value || typeof value !== 'object') return false;
  const { id, club_name, course_name } = value as Partial<CourseSummary>;
  const hasId = typeof id === 'number' ? Number.isFinite(id) : typeof id === 'string' && id.trim() !== '';
  return hasId && typeof club_name === 'string' && typeof course_name === 'string';
};

const hasTeeRatings = (value: unknown): value is TeeBox => {
  if (!value || typeof value !== 'object') return false;
  const { tee_name, course_rating, slope_rating } = value as Partial<TeeBox>;
  return typeof tee_name === 'string' && tee_name.trim() !== '' &&
    typeof course_rating === 'number' && course_rating >= RATING_RANGE.min && course_rating <= RATING_RANGE.max &&
    typeof slope_rating === 'number' && Number.isInteger(slope_rating) &&
    slope_rating >= SLOPE_RANGE.min && slope_rating <= SLOPE_RANGE.max;
};

const validTees = (value: unknown): TeeBox[] => Array.isArray(value) ? value.filter(hasTeeRatings) : [];

// GolfCourseAPI ids are short strings (e.g. "86gj0vqf"); older payloads used numbers.
// Some courses have no tee list for one or both genders, so missing arrays become [].
const toCourseDetails = (value: unknown): CourseDetails | null => {
  if (!isCourseSummary(value) || !value.location || typeof value.location !== 'object') return null;
  const candidate = value as CourseDetails;
  const tees = candidate.tees;
  return {
    ...candidate,
    tees: {
      male: validTees(tees?.male),
      female: validTees(tees?.female),
    },
  };
};

/**
 * The Fairway Finder proxy passes GolfCourseAPI's detail payload through directly.
 * Keep accepting the old wrapped shape as a compatibility fallback for stale callers/tests.
 */
export const normalizeCourseDetailsResponse = (value: unknown): CourseDetails | null => {
  const direct = toCourseDetails(value);
  if (direct) return direct;
  if (!value || typeof value !== 'object') return null;
  return toCourseDetails((value as { course?: unknown }).course);
};

/**
 * Search failures deliberately reject instead of being converted to an empty result.
 * Callers can therefore distinguish a real "no courses found" response from a provider,
 * network, or proxy failure and present an honest error state to the user.
 */
export async function searchCourses(query: string, signal?: AbortSignal): Promise<CourseSummary[]> {
  const cleaned = query.trim().toLowerCase();
  if (!cleaned) return [];

  const url = `${API_BASE}/search?search_query=${encodeURIComponent(cleaned)}`;
  const res = await fetch(url, signal ? { signal } : undefined);

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Course search failed (${res.status}): ${text}`);
  }

  const data: unknown = await res.json();
  if (!data || typeof data !== 'object') {
    throw new Error('Course search returned an invalid response.');
  }

  const courses = (data as { courses?: unknown }).courses;
  if (courses === undefined) return [];
  if (!Array.isArray(courses)) {
    throw new Error('Course search returned an invalid courses payload.');
  }

  const matches = courses.filter(isCourseSummary);
  if (courses.length > 0 && matches.length === 0) {
    throw new Error('Course search returned an invalid courses payload.');
  }
  return matches;
}

/**
 * Course-detail failures reject so callers never have to treat provider/network failures
 * as a missing course. An empty id is also invalid input and rejects before any request.
 */
export async function getCourseById(id: string, signal?: AbortSignal): Promise<CourseDetails> {
  const trimmedId = id.trim();
  if (!trimmedId) {
    throw new Error('Course id is required.');
  }

  const url = `${API_BASE}/${encodeURIComponent(trimmedId)}`;
  const res = await fetch(url, signal ? { signal } : undefined);

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Course details failed (${res.status}): ${text}`);
  }

  const json: unknown = await res.json();
  const course = normalizeCourseDetailsResponse(json);
  if (!course || String(course.id) !== trimmedId) {
    throw new Error('Course details returned an invalid payload.');
  }

  return course;
}
