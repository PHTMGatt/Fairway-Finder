// src/pages/Trips/SavedTrips.tsx

import React from 'react';
import { Navigate } from 'react-router-dom';
import { useQuery } from '@apollo/client';
import { FaFlagCheckered, FaSearch } from 'react-icons/fa';
import Notice from '../../components/ui/Notice';
import { Button, PageHeader } from '../../components/ui/primitives';
import TripList from '../../components/TripList/TripList';
import Auth from '../../utils/auth';
import { QUERY_TRIPS } from '../../utils/queries';
import './SavedTrips.css';

const SavedTrips: React.FC = () => {
  const isLoggedIn = Auth.loggedIn();

  const { loading, error, data } = useQuery(QUERY_TRIPS, {
    skip: !isLoggedIn,
  });

  if (!isLoggedIn) {
    return <Navigate to="/login" replace />;
  }

  const trips = data?.trips || [];

  return (
    <main className="saved-trips">
      <PageHeader title="Your golf trips" />

      <div className="saved-trips__actions">
        <Button to="/courses" variant="secondary" icon={<FaSearch />}>
          Find a Course
        </Button>
        <Button to="/plan-trip" icon={<FaFlagCheckered />}>
          Plan New Trip
        </Button>
      </div>

      {loading ? (
        <Notice className="saved-trips__status">
          <strong>Loading your trip board…</strong>
          <span>Pulling together saved golf plans and course details.</span>
        </Notice>
      ) : error ? (
        <Notice tone="danger" className="saved-trips__status">
          <strong>Could not load your trips.</strong>
          <span>{error.message}</span>
        </Notice>
      ) : (
        <section className="saved-trips__board" aria-labelledby="saved-trips-board-title">
          <h2 id="saved-trips-board-title">
            {trips.length} {trips.length === 1 ? 'trip' : 'trips'} in your hub
          </h2>
          <p>Open a trip to manage the course, route, weather, players, and scorecard.</p>
          <TripList trips={trips} title="" />
        </section>
      )}
    </main>
  );
};

export default SavedTrips;
