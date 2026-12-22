// client/src/pages/Trips/useTeeRating.ts
// Course rating + slope for the trip course: stored values first, then the golf course API.
import { useCallback, useEffect, useState } from 'react';
import { CourseLayout, layoutFromTee } from '../../components/ScoreCard/courseLayout';
import {
  PersistedTripCourse,
  TeeRating,
  resolveGolfCourseLookup,
  storedTeeRating,
} from './tripDetailsCourse';

interface Tee {
  tee_name: string;
  course_rating: number;
  slope_rating: number;
  par_total?: number;
  total_yards?: number;
  holes?: unknown;
}

interface GolfCourseDetail {
  tees?: { male?: Tee[]; female?: Tee[] };
}

/** The directory answers { course: {...} }; older proxies passed the course itself. */
interface GolfCourseAPIResponse extends GolfCourseDetail {
  course?: GolfCourseDetail;
}

export const useTeeRating = (course?: PersistedTripCourse | null) => {
  const [teeRating, setTeeRating] = useState<TeeRating | null>(null);
  const [layout, setLayout] = useState<CourseLayout | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async (selectedCourse: PersistedTripCourse) => {
    // A rating saved with the trip wins; the directory is still asked for par and yardage.
    const persisted = storedTeeRating(selectedCourse);
    setTeeRating(persisted);
    setError('');

    const lookup = resolveGolfCourseLookup(selectedCourse);
    if (!lookup) {
      setLayout(null);
      return;
    }

    try {
      setError('');
      let courseId: string;

      if (lookup.kind === 'details') {
        courseId = lookup.id;
      } else {
        const search = await fetch(
          `/api/golf/search?search_query=${encodeURIComponent(lookup.query)}`
        );
        if (!search.ok) throw new Error('Unable to search golf course details');

        const searchJson = await search.json();
        const firstResult = searchJson.courses?.[0];
        if (!firstResult?.id) {
          setLayout(null);
          return;
        }
        courseId = String(firstResult.id);
      }

      const details = await fetch(`/api/golf/${encodeURIComponent(courseId)}`);
      if (!details.ok) throw new Error('Unable to load golf course details');

      const fullData: GolfCourseAPIResponse = await details.json();
      const detail = fullData.course ?? fullData;
      const firstTee = detail.tees?.male?.[0] ?? detail.tees?.female?.[0];
      if (!firstTee) throw new Error('No tee data found');

      setLayout(layoutFromTee(firstTee));
      if (!persisted) setTeeRating({ slopeRating: firstTee.slope_rating, courseRating: firstTee.course_rating });
    } catch (requestError: unknown) {
      setLayout(null);
      // With a saved rating the missing extras are not worth an error on the round page.
      if (!persisted) {
        setError(requestError instanceof Error ? requestError.message : 'Error loading slope/rating');
        setTeeRating(null);
      }
    }
  }, []);

  useEffect(() => {
    if (course) void load(course);
    else {
      setTeeRating(null);
      setLayout(null);
    }
  }, [course, load]);

  return { teeRating, layout, error };
};
