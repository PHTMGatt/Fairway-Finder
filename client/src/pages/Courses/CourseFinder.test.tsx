import { renderToStaticMarkup } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const searchState = vi.hoisted(() => ({
  value: {
    courses: [] as unknown[],
    loading: false,
    error: '',
    searchedCity: '',
    search: () => Promise.resolve(),
    searchNear: () => Promise.resolve(),
  },
}));

vi.mock('./useCourseSearch', () => ({ NEAR_ME_LABEL: 'your location', useCourseSearch: () => searchState.value }));
vi.mock('./useStartRound', () => ({
  useStartRound: () => ({ startRound: vi.fn(), startingId: null, error: '' }),
}));

import CourseFinder from './CourseFinder';

const course = (n: number, rating: number | null = null) => ({
  name: `Course ${n}`,
  address: `${n} Fairway Dr`,
  rating,
  place_id: `place-${n}`,
  location: { lat: 1, lng: 2 },
});

const render = () =>
  renderToStaticMarkup(
    <StaticRouter location="/courses">
      <CourseFinder />
    </StaticRouter>
  );

describe('CourseFinder copy and semantics', () => {
  beforeEach(() => {
    searchState.value = {
      courses: [],
      loading: false,
      error: '',
      searchedCity: '',
      search: () => Promise.resolve(),
      searchNear: () => Promise.resolve(),
    };
  });

  it('titles the page "Find a course" with no subtitle', () => {
    const html = render();
    expect(html).toContain('>Find a course</h1>');
    expect(html).not.toContain('ff-page-header__subtitle');
  });

  it('names the city input through its label, not an aria-label', () => {
    const html = render();
    const label = html.match(/<label for="([^"]+)"[^>]*>Course search city<\/label>/);
    expect(label).not.toBeNull();
    const input = html.match(new RegExp(`<input[^>]*id="${label![1]}"[^>]*>`));
    expect(input).not.toBeNull();
    expect(input![0]).not.toContain('aria-label');
  });

  it('shows plain loading copy in a status notice', () => {
    searchState.value.loading = true;
    const html = render();
    expect(html).toContain('Searching nearby fairways…');
    expect(html).toContain('role="status"');
    expect(html).not.toContain('course-finder__status');
  });

  it('shows errors in a single danger alert', () => {
    searchState.value.error = 'Could not load courses. Try again in a moment.';
    const html = render();
    expect(html).toContain('ff-notice--danger');
    expect(html.match(/role="alert"/g)).toHaveLength(1);
    expect(html).not.toContain('course-finder__status');
  });

  it('heads results with a plain count and drops the provider-count line', () => {
    searchState.value.courses = [course(1), course(2, 4.5)];
    searchState.value.searchedCity = 'Arcadia';
    expect(render()).toContain('>2 courses</h2>');
    expect(render()).not.toContain('returned by the search');

    searchState.value.courses = [course(1)];
    const html = render();
    expect(html).toContain('>1 course</h2>');
    expect(html).not.toContain('returned by the search');
  });
});

describe('CourseFinder near the phone', () => {
  it('says the results are near you after a location search', () => {
    searchState.value = {
      courses: [course(1), course(2)],
      loading: false,
      error: '',
      searchedCity: 'your location',
      search: () => Promise.resolve(),
      searchNear: () => Promise.resolve(),
    };
    expect(render()).toContain('2 courses near you');
  });
});
