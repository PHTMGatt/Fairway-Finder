// client/src/pages/Trips/TripDetails.tsx
// Game day first: the scorecard sits right under the trip title; course + weather follow.
import React, { useState } from 'react';
import { useMutation, useQuery } from '@apollo/client';
import { useNavigate, useParams } from 'react-router-dom';
import { FaTrashAlt } from 'react-icons/fa';
import { QUERY_MY_TRIPS, QUERY_TRIP } from '../../utils/queries';
import { DELETE_TRIP } from '../../utils/mutations';
import Notice from '../../components/ui/Notice';
import { Button, PageHeader, Panel, Skeleton } from '../../components/ui/primitives';
import { TripDeleteError } from '../../components/TripList/TripList';
import { deleteTripFromDetails } from './deleteTripFromDetails';
import ScoreCard from '../../components/ScoreCard/ScoreCard';
import { formatTripDate } from '../../components/TripList/TripList.utils';
import TripCoursePanel, { TripCourse } from './TripCoursePanel';
import TripWeatherPanel from './TripWeatherPanel';
import { useTeeRating } from './useTeeRating';
import './TripDetails.css';

const Status: React.FC<{ tone?: 'info' | 'danger'; children: React.ReactNode }> = ({
  tone = 'info',
  children,
}) => (
  <div className="trip-details">
    <Notice tone={tone} className="trip-details__status">
      {children}
    </Notice>
  </div>
);

const TripDetails: React.FC = () => {
  const { tripId } = useParams<{ tripId: string }>();
  const { loading, error, data } = useQuery(QUERY_TRIP, {
    variables: { id: tripId },
    skip: !tripId,
  });
  const trip = data?.trip;
  const course: TripCourse | undefined = trip?.courses?.[0];
  const tee = useTeeRating(course);
  const navigate = useNavigate();
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleteTrip, { loading: deleting }] = useMutation(DELETE_TRIP, {
    update(cache, { data: deleted }) {
      const id = deleted?.deleteTrip?._id;
      if (!id) return;
      cache.evict({ id: cache.identify({ __typename: 'Trip', _id: id }) });
      cache.gc();
    },
    refetchQueries: [QUERY_MY_TRIPS],
  });

  const handleDelete = async () => {
    if (!trip) return;
    setDeleteError(null);
    setDeleteError(
      await deleteTripFromDetails(
        trip,
        (options) => deleteTrip(options),
        (prompt) => window.confirm(prompt),
        () => navigate('/saved-trips', { replace: true })
      )
    );
  };

  if (!tripId) return <Status tone="danger">No trip ID provided.</Status>;
  if (loading) return <Skeleton label="Loading your round" shape={['title', 'line', 'card', 'row', 'row']} />;
  if (error || !trip) {
    return <Status tone="danger">Error loading trip: {error?.message || 'Trip not found'}</Status>;
  }

  return (
    <div className="trip-details">
      <PageHeader
        title={trip.name}
        subtitle={
          <>
            {formatTripDate(trip.date)}
            {/* The course name is in the Course card below; phones drop it here to keep one line. */}
            {course?.name && <span className="trip-details__subtitle-course"> · {course.name}</span>}
          </>
        }
        className="trip-details__header"
        action={
          <Button
            variant="danger"
            icon={<FaTrashAlt aria-hidden="true" />}
            onClick={() => void handleDelete()}
            disabled={deleting}
            aria-label={`Delete ${trip.name}`}
          >
            Delete
          </Button>
        }
      />
      <TripDeleteError message={deleteError} />

      <Panel title="Players & scorecard" className="trip-details__scorecard">
        <ScoreCard
          tripId={tripId}
          courseRating={tee.teeRating?.courseRating ?? null}
          slope={tee.teeRating?.slopeRating ?? null}
          layout={tee.layout}
        />
      </Panel>

      <TripCoursePanel course={course} teeRating={tee.teeRating} layout={tee.layout} teeError={tee.error} />
      <TripWeatherPanel course={course} tripDate={trip.date} />
    </div>
  );
};

export default TripDetails;
