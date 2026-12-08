import { afterEach, describe, expect, it, vi } from 'vitest';
import { getCourseById, normalizeCourseDetailsResponse, searchCourses } from './HandicapAPI';

const course = {
  id: 123,
  club_name: 'Example Golf Club',
  course_name: 'Championship',
  location: { address: '1 Fairway Dr' },
  tees: {
    male: [{ tee_name: 'Blue', course_rating: 72.1, slope_rating: 131 }],
    female: [],
  },
};

describe('GolfCourseAPI detail response contract', () => {
  it('accepts the direct provider payload returned by the Fairway Finder proxy', () => {
    expect(normalizeCourseDetailsResponse(course)).toEqual(course);
  });

  it('keeps compatibility with the former wrapped response shape', () => {
    expect(normalizeCourseDetailsResponse({ course })).toEqual(course);
  });

  it('rejects malformed detail payloads', () => {
    expect(normalizeCourseDetailsResponse(null)).toBeNull();
    expect(normalizeCourseDetailsResponse({ id: 123 })).toBeNull();
  });

  it('accepts real GolfCourseAPI string ids', () => {
    const live = normalizeCourseDetailsResponse({ course: { ...course, id: '86gj0vqf' } });
    expect(live?.id).toBe('86gj0vqf');
  });

  it('treats a course with no tee data as empty tee lists (rating/slope are typed instead)', () => {
    const noTees = normalizeCourseDetailsResponse({ course: { ...course, tees: null } });
    expect(noTees?.tees).toEqual({ male: [], female: [] });
    const partial = normalizeCourseDetailsResponse({ course: { ...course, tees: {} } });
    expect(partial?.tees).toEqual({ male: [], female: [] });
  });

  it('only offers tees with complete, usable ratings from the provider', () => {
    const blue = course.tees.male[0];
    const gold = { tee_name: 'Gold', course_rating: 67.4, slope_rating: 110 };
    const result = normalizeCourseDetailsResponse({
      ...course,
      tees: {
        male: [null, { ...blue, course_rating: null }, { ...blue, slope_rating: 0 }, blue],
        female: [{ ...gold, slope_rating: 110.5 }, { ...gold, tee_name: '' }, gold],
      },
    });

    expect(result?.tees).toEqual({ male: [blue], female: [gold] });
  });
});

describe('handicap course lookup', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('forwards cancellation and provides valid matches for course selection', async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ courses: [null, course] }));
    vi.stubGlobal('fetch', fetchMock);
    const { signal } = new AbortController();

    await expect(searchCourses(' Lake & Hill ', signal)).resolves.toEqual([course]);
    expect(fetchMock).toHaveBeenCalledWith('/api/golf/search?search_query=lake%20%26%20hill', { signal });
  });

  it('rejects details for a different course than the one selected', async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json(course));
    vi.stubGlobal('fetch', fetchMock);
    const { signal } = new AbortController();

    await expect(getCourseById('456', signal)).rejects.toThrow('invalid payload');
    expect(fetchMock).toHaveBeenCalledWith('/api/golf/456', { signal });
  });
});
