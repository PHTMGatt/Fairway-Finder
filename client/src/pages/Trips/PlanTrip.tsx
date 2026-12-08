// client/src/pages/Trips/PlanTrip.tsx
import React, { useEffect, useRef, useState, FormEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../pages/Auth/AuthContext';
import { useMutation } from '@apollo/client';
import { ADD_TRIP } from '../../utils/mutations';
import { QUERY_TRIPS } from '../../utils/queries';
import Notice from '../../components/ui/Notice';
import { Button, Field, PageHeader, Panel } from '../../components/ui/primitives';
import CourseResults from './CourseResults';
import { nextTripName } from './planTripForm';
import { todayIso } from '../Courses/useStartRound';
import LocationAutocomplete from '../../components/LocationAutocomplete/LocationAutocomplete';
import { useCourseSearch } from '../Courses/useCourseSearch';
import {
  CourseSearchResult,
  readPlanTripPrefill,
  toTripCourseInput,
} from './planTripCourse';
import './PlanTrip.css';

const PlanTrip: React.FC = () => {
  const { isLoggedIn } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [prefill] = useState(() => readPlanTripPrefill(location.state));

  const [searchCity, setSearchCity] = useState<string>(prefill.city);
  const {
    courses: courseOptions,
    loading: courseLoading,
    error: searchError,
    searchedCity,
    search,
    dismissMessage,
  } = useCourseSearch();
  const courseError =
    searchError ||
    (searchedCity && !courseOptions.length ? `No courses found near “${searchedCity}.”` : '');
  const [selectedCourse, setSelectedCourse] = useState<CourseSearchResult | null>(
    prefill.course
  );

  // Trip name follows the course until the user types their own; lastAutoName tells the two apart.
  const [tripName, setTripName] = useState<string>(prefill.course?.name ?? '');
  const lastAutoName = useRef<string>(prefill.course?.name ?? '');
  // Local calendar day, not the UTC one; fixed for this visit so value and min agree.
  const [today] = useState<string>(() => todayIso());
  // Below 960px a chosen course collapses the results to that row; Change brings the list back.
  const [collapsed, setCollapsed] = useState(false);
  const [listNote, setListNote] = useState('');
  const detailsTitle = useRef<HTMLDivElement>(null);
  const resultsRef = useRef<HTMLUListElement>(null);
  const focusSelected = useRef(false);
  const [tripDate, setTripDate] = useState<string>(today);
  const [submitError, setSubmitError] = useState<string>('');

  const [addTrip, { loading: savingTrip }] = useMutation(ADD_TRIP, {
    refetchQueries: [{ query: QUERY_TRIPS }],
  });

  useEffect(() => {
    if (!collapsed && focusSelected.current) {
      focusSelected.current = false;
      resultsRef.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus();
    }
  }, [collapsed]);

  if (!isLoggedIn) {
    return <Navigate to="/login?next=plan-trip" replace />;
  }

  const handleCourseSearch = (e: FormEvent) => {
    e.preventDefault();
    setSelectedCourse(null);
    setCollapsed(false);
    setListNote('');
    void search(searchCity);
  };

  const handleSelectCourse = (course: CourseSearchResult) => {
    setSelectedCourse(course);
    const previousAuto = lastAutoName.current;
    setTripName((current) => nextTripName(current, previousAuto, course.name));
    lastAutoName.current = course.name;
    setCollapsed(true);
    if (window.matchMedia('(max-width: 959px)').matches) {
      requestAnimationFrame(() => detailsTitle.current?.focus());
    }
    setListNote('');
  };

  const handleChangeCourse = () => {
    focusSelected.current = true;
    setCollapsed(false);
    setListNote(`Showing all ${courseOptions.length} courses.`);
  };

  const handleTripSave = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError('');

    if (!tripName.trim() || !tripDate || !selectedCourse) {
      setSubmitError('Trip name, date, and course are required.');
      return;
    }

    try {
      const { data } = await addTrip({
        variables: {
          input: {
            name: tripName.trim(),
            date: tripDate,
            course: toTripCourseInput(selectedCourse),
          },
        },
      });
      const newId = data?.addTrip?._id;
      if (!newId) throw new Error('Trip creation failed.');

      navigate(`/trip/${newId}`);
    } catch (err: unknown) {
      setSubmitError(
        err instanceof Error && err.message ? err.message : 'Something went wrong.'
      );
    }
  };

  return (
    <div className="plan-trip">
      <PageHeader title="Plan Ahead" className="plan-trip__header" />

      <Panel title="Choose a course">
        <form className="plan-trip__search" onSubmit={handleCourseSearch}>
          <Field label="Trip course city" hideLabel>
            {({ id }) => (
              <LocationAutocomplete
                id={id}
                value={searchCity}
                onChange={setSearchCity}
                placeholder="City, state"
                inputClassName="ff-input"
                disabled={courseLoading}
              />
            )}
          </Field>
          <Button type="submit" variant="secondary" disabled={courseLoading}>
            {courseLoading ? 'Searching…' : 'Find Courses'}
          </Button>
        </form>

        {courseError && (
          <Notice tone="danger" onClose={dismissMessage} className="plan-trip__alert">
            {courseError}
          </Notice>
        )}

        {courseOptions.length > 0 && (
          <CourseResults
            ref={resultsRef}
            courses={courseOptions}
            selectedId={selectedCourse?.place_id ?? null}
            collapsed={collapsed}
            onSelect={handleSelectCourse}
            onChange={handleChangeCourse}
          />
        )}
        <span className="ff-visually-hidden" role="status">
          {listNote}
        </span>
      </Panel>

      <Panel title="Round details" className="plan-trip__ticket">
        <div className="plan-trip__selection" role="status" ref={detailsTitle} tabIndex={-1}>
          {selectedCourse ? (
            <>
              <strong>{selectedCourse.name}</strong>
              {selectedCourse.address && <span>{selectedCourse.address}</span>}
            </>
          ) : (
            <span>Pick a course first.</span>
          )}
        </div>

        <form className="plan-trip__details" onSubmit={handleTripSave}>
          <Field label="Trip name">
            <input
              type="text"
              placeholder="Northern Michigan weekend"
              value={tripName}
              onChange={(e) => setTripName(e.target.value)}
              autoComplete="off"
            />
          </Field>
          <Field label="Play date">
            <input type="date" value={tripDate} min={today} onChange={(e) => setTripDate(e.target.value)} />
          </Field>
          <Button type="submit" block disabled={savingTrip || !selectedCourse}>
            {savingTrip ? 'Saving…' : 'Create Trip'}
          </Button>
        </form>

        {submitError && (
          <Notice tone="danger" onClose={() => setSubmitError('')} className="plan-trip__alert">
            {submitError}
          </Notice>
        )}
      </Panel>
    </div>
  );
};

export default PlanTrip;
