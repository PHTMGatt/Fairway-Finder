// client/src/pages/Courses/courseApi.ts
import { CourseSearchResult } from '../Trips/planTripCourse';

export const fetchCourses = async (city: string): Promise<CourseSearchResult[]> => {
  const response = await fetch(`/api/courses?${new URLSearchParams({ city }).toString()}`);
  if (!response.ok) throw new Error('Failed to fetch courses');
  return response.json();
};

/** Courses around a phone position ("Start a round" from Home), sent to about 1 km: enough to find them. */
export const fetchCoursesNear = async (lat: number, lng: number): Promise<CourseSearchResult[]> => {
  const params = new URLSearchParams({ lat: lat.toFixed(2), lng: lng.toFixed(2) });
  const response = await fetch(`/api/courses?${params.toString()}`);
  if (!response.ok) throw new Error('Failed to fetch courses');
  return response.json();
};

/** Where the phone is, or null if location is off, refused or too slow. */
export const currentPosition = (timeoutMs = 8000): Promise<{ lat: number; lng: number } | null> =>
  new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: false, timeout: timeoutMs, maximumAge: 10 * 60 * 1000 }
    );
  });
