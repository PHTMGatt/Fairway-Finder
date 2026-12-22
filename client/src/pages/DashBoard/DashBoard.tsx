// src/pages/Dashboard/DashBoard.tsx

import React from 'react';
import { useQuery } from '@apollo/client';
import { Navigate } from 'react-router-dom';
import { FaFlagCheckered, FaSearch } from 'react-icons/fa';
import Notice from '../../components/ui/Notice';
import { Button, PageHeader } from '../../components/ui/primitives';
import TripList from '../../components/TripList/TripList';
import Auth from '../../utils/auth';
import AccountPanel from './AccountPanel';
import { QUERY_MY_TRIPS } from '../../utils/queries';
import './DashBoard.css';

const Dashboard: React.FC = () => {
  const isLoggedIn = Auth.loggedIn();
  const { loading, error, data } = useQuery(QUERY_MY_TRIPS, {
    skip: !isLoggedIn,
  });

  if (!isLoggedIn) {
    return <Navigate to="/login" replace />;
  }

  const myTrips = data?.me?.trips || [];

  return (
    <div className="dashboard">
      <PageHeader title="Golf trips, ready when the group is." />

      <div className="dashboard__actions">
        <Button to="/courses" variant="secondary" icon={<FaSearch />}>
          Find Courses
        </Button>
        <Button to="/plan-trip" icon={<FaFlagCheckered />}>
          Plan a Trip
        </Button>
      </div>

      <section className="dashboard__content" aria-labelledby="dashboard-trips-title">
        <h2 id="dashboard-trips-title">
          {myTrips.length} {myTrips.length === 1 ? 'trip' : 'trips'} on your board
        </h2>
        <p>Open any trip to continue planning or manage game-day details.</p>

        {loading ? (
          <Notice className="dashboard__status">Loading your trips…</Notice>
        ) : error ? (
          <Notice tone="danger" className="dashboard__status">
            <strong>Could not load your trips.</strong>
            <span>{error.message}</span>
          </Notice>
        ) : (
          <TripList trips={myTrips} title="" />
        )}
      </section>

      <AccountPanel />
    </div>
  );
};

export default Dashboard;
