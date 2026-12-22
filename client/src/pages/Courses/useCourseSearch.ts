// client/src/pages/Courses/useCourseSearch.ts
// City course search state, shared by Course Finder and Plan Ahead.
import { useState } from 'react';
import { CourseSearchResult } from '../Trips/planTripCourse';
import { currentPosition, fetchCourses, fetchCoursesNear } from './courseApi';

/** What a "near me" search reports as its searched place. */
export const NEAR_ME_LABEL = 'your location';

export const useCourseSearch = () => {
  const [courses, setCourses] = useState<CourseSearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  /** City of the last search that succeeded; '' before one and while searching. */
  const [searchedCity, setSearchedCity] = useState('');

  const search = async (rawCity: string) => {
    const city = rawCity.trim();
    setCourses([]);
    setError('');
    setSearchedCity('');
    if (!city) {
      setError('Please enter a city name.');
      return;
    }

    setLoading(true);
    try {
      setCourses(await fetchCourses(city));
      setSearchedCity(city);
    } catch {
      setError('Could not load courses. Try again in a moment.');
    } finally {
      setLoading(false);
    }
  };

  /** Courses around the phone. Falls back to a plain message when location is off. */
  const searchNear = async () => {
    setCourses([]);
    setError('');
    setSearchedCity('');
    setLoading(true);
    try {
      const position = await currentPosition();
      if (!position) {
        setError('Location is off. Type your city instead.');
        return;
      }
      setCourses(await fetchCoursesNear(position.lat, position.lng));
      setSearchedCity(NEAR_ME_LABEL);
    } catch {
      setError('Could not load courses. Try again in a moment.');
    } finally {
      setLoading(false);
    }
  };

  /** Clears an error or "nothing found" message. */
  const dismissMessage = () => {
    setError('');
    setSearchedCity('');
  };

  return { courses, loading, error, searchedCity, search, searchNear, dismissMessage };
};
