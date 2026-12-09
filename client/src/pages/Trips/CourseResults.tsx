// client/src/pages/Trips/CourseResults.tsx
// Plan Ahead search results. Below 960px, once a course is chosen the list collapses to that row
// plus a "Change" button (CSS decides; on wide screens the full list always stays).
import { forwardRef } from 'react';
import { FaCheck, FaStar } from 'react-icons/fa';
import { ListRow } from '../../components/ui/primitives';
import { CourseSearchResult } from './planTripCourse';
import { courseLocality } from './courseLocality';

// The chosen row carries a short "City, ST" line too; CSS shows it instead of the full address
// only when the list is collapsed on phones (the Details card below still has the full address).
const meta = (course: CourseSearchResult, collapsedRow: boolean) => {
  const full = course.address || 'Address unavailable';
  const short = collapsedRow && course.address ? courseLocality(course.address) : full;
  if (short === full) return full;
  return (
    <>
      <span className="plan-trip__address-full">{full}</span>
      <span className="plan-trip__address-short">{short}</span>
    </>
  );
};

const trailing = (course: CourseSearchResult, selected: boolean) => {
  const { rating } = course;
  const hasRating = typeof rating === 'number';
  if (!hasRating && !selected) return undefined;
  return (
    <>
      {typeof rating === 'number' && (
        <span className="plan-trip__rating" aria-label={`Rated ${rating} out of 5`}>
          <FaStar aria-hidden="true" /> {rating.toFixed(1)}
        </span>
      )}
      {selected && <FaCheck className="plan-trip__check" aria-hidden="true" />}
    </>
  );
};

interface CourseResultsProps {
  courses: CourseSearchResult[];
  selectedId: string | null;
  collapsed: boolean;
  onSelect: (course: CourseSearchResult) => void;
  onChange: () => void;
}

const CourseResults = forwardRef<HTMLUListElement, CourseResultsProps>(
  ({ courses, selectedId, collapsed, onSelect, onChange }, listRef) => {
    const collapsible = collapsed && selectedId !== null;
    return (
      <div className={`plan-trip__results-wrap${collapsible ? ' is-collapsed' : ''}`}>
        <ul ref={listRef} className="plan-trip__results" aria-label="Course search results">
          {courses.map((course) => {
            const selected = selectedId === course.place_id;
            return (
              <li key={course.place_id} className={selected ? 'is-selected' : undefined}>
                <ListRow
                  title={course.name}
                  meta={meta(course, collapsible && selected)}
                  trailing={trailing(course, selected)}
                  onClick={() => onSelect(course)}
                  pressed={selected}
                  chevron={false}
                />
              </li>
            );
          })}
        </ul>
        {collapsible && (
          <button type="button" className="plan-trip__change" onClick={onChange}>
            Change<span className="ff-visually-hidden"> course</span>
          </button>
        )}
      </div>
    );
  }
);
CourseResults.displayName = 'CourseResults';

export default CourseResults;
