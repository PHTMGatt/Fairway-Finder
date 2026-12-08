// client/src/pages/Home/Home.tsx

import { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { FaCalendarAlt, FaCloudSun, FaMapMarkedAlt } from 'react-icons/fa';
import { useQuery } from '@apollo/client';
import { QUERY_TRIPS } from '../../utils/queries';
import TripList from '../../components/TripList/TripList';
import GuestDemoButton from '../../components/GuestDemoButton';
import Auth from '../../utils/auth';
import { getHomePrimaryActions, getHomeTools } from './homeModel';
import './Home.css';

const toolIcons: Record<string, ReactNode> = {
  'Plan Ahead': <FaCalendarAlt aria-hidden="true" />,
  'Route Planner': <FaMapMarkedAlt aria-hidden="true" />,
  Weather: <FaCloudSun aria-hidden="true" />,
};

const Home: React.FC = () => {
  const isLoggedIn = Auth.loggedIn();
  const primaryActions = getHomePrimaryActions(isLoggedIn);
  const tools = getHomeTools();

  const { loading, error, data } = useQuery(QUERY_TRIPS, {
    skip: !isLoggedIn,
  });
  const trips = data?.trips || [];

  return (
    <div className={isLoggedIn ? "home" : "home home--visitor"}>
      <section className="home__hero" aria-labelledby="home-title">
        <div className="home__cover-copy">
          <h1 id="home-title" className="home__title">
            Find your <em>next fairway.</em>
          </h1>
          <p className="home__subtitle">
            Find a course nearby and keep score from the first tee to the clubhouse.
          </p>

          <div className="home__buttons">
            {primaryActions.map((action, index) => (
              <Link
                key={action.path}
                className={`home__btn${index === 0 ? ' home__btn--primary' : ''}`}
                to={action.path}
              >
                {action.label}
              </Link>
            ))}
          </div>

          {!isLoggedIn && (
            <div className="home__guest">
              <GuestDemoButton className="home__btn home__btn--guest" label="See a sample round" />
            </div>
          )}
        </div>
        <div className="home__landscape" aria-hidden="true" />
      </section>

      {isLoggedIn && (
        <section className="home__saved-trips" aria-labelledby="saved-trips-title">
          <div className="home__section-heading home__section-heading--row">
            <div>
              <h2 id="saved-trips-title">Your trips</h2>
            </div>
            <Link className="home__text-link" to="/saved-trips">
              View all rounds
            </Link>
          </div>

          {loading ? (
            <p className="home__status">Loading trips…</p>
          ) : error ? (
            <p className="home__status home__status--error">Unable to load trips: {error.message}</p>
          ) : trips.length ? (
            <TripList trips={trips} title="" />
          ) : (
            <div className="home__empty">
              <strong>No trips yet.</strong>
              <span>Start with a course and build your first trip.</span>
              <Link className="home__btn home__btn--primary" to="/plan-trip">
                Plan your first trip
              </Link>
            </div>
          )}
        </section>
      )}

      <section className="home__tools" aria-labelledby="tools-title">
        <div className="home__section-heading">
          <h2 id="tools-title">Before you tee off</h2>
        </div>
        <nav className="home__tool-grid" aria-label="Fairway Finder tools">
          {tools.map((tool) => (
            <Link key={tool.path} className="home__tool" to={tool.path}>
              <span className="home__tool-icon">{toolIcons[tool.label]}</span>
              <strong>{tool.label}</strong>
              <span>{tool.description}</span>
            </Link>
          ))}
        </nav>
      </section>
    </div>
  );
};

export default Home;
