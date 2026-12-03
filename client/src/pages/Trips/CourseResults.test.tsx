import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import CourseResults from './CourseResults';

const courses = [
  { name: 'Arcadia Bluffs', address: 'Arcadia, MI', rating: 4.8, place_id: 'a', location: { lat: 1, lng: 2 } },
  { name: 'Pebble Beach', address: 'Pebble Beach, CA', rating: null, place_id: 'b', location: { lat: 3, lng: 4 } },
];

const render = (selectedId: string | null, collapsed: boolean) =>
  renderToStaticMarkup(
    <CourseResults
      courses={courses}
      selectedId={selectedId}
      collapsed={collapsed}
      onSelect={vi.fn()}
      onChange={vi.fn()}
    />
  );

describe('CourseResults', () => {
  it('shows a check mark only on the selected row, beside aria-pressed', () => {
    const html = render('a', false);
    expect(html.match(/plan-trip__check/g)).toHaveLength(1);
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain('aria-pressed="false"');
    expect(html.indexOf('plan-trip__check')).toBeLessThan(html.indexOf('Pebble Beach'));
  });

  it('shows the check even for a course without a rating', () => {
    expect(render('b', false)).toContain('plan-trip__check');
  });

  it('has no Change button until a course is chosen and the list is collapsed', () => {
    expect(render(null, true)).not.toContain('plan-trip__change');
    expect(render('a', false)).not.toContain('plan-trip__change');
    expect(render('a', false)).not.toContain('is-collapsed');
  });

  it('collapses to the chosen row with a Change button', () => {
    const html = render('a', true);
    expect(html).toContain('is-collapsed');
    expect(html).toContain('<li class="is-selected">');
    expect(html).toContain('plan-trip__change');
    expect(html).toContain('Change<span class="ff-visually-hidden"> course</span>');
  });
});
