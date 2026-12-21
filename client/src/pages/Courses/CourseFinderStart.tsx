// client/src/pages/Courses/CourseFinderStart.tsx
// Look E only: what Play shows before the first search (destination shortcuts and the three steps).
// The tiles run the same city search as the search box; the photos are mood shots, not those cities.
import React from 'react';
import { FaArrowRight, FaFlagCheckered, FaListOl, FaSearchLocation } from 'react-icons/fa';

export const START_CITIES = [
  { city: 'Myrtle Beach, SC', note: 'Coastal links', tone: 'amber' },
  { city: 'Scottsdale, AZ', note: 'Desert golf', tone: 'rose' },
  { city: 'Pinehurst, NC', note: 'Classic pines', tone: 'sage' },
  { city: 'Traverse City, MI', note: 'Lakes and hills', tone: 'sky' },
] as const;

interface Props {
  onPick: (city: string) => void;
  disabled?: boolean;
}

const CourseFinderStart: React.FC<Props> = ({ onPick, disabled }) => (
  <>
    <section className="cf-start" aria-labelledby="cf-start-title">
      <div className="cf-start__head">
        <p className="cf-start__eyebrow">Not sure where?</p>
        <h2 id="cf-start-title">Start with a golf town</h2>
      </div>
      <ul className="cf-start__tiles">
        {START_CITIES.map(({ city, note, tone }, i) => (
          <li key={city} style={{ '--i': i } as React.CSSProperties}>
            <button
              type="button"
              className={`cf-tile cf-tile--${tone}`}
              onClick={() => onPick(city)}
              disabled={disabled}
              aria-label={`Search courses near ${city}`}
            >
              <span className="cf-tile__photo" aria-hidden="true" />
              <span className="cf-tile__text">
                <span className="cf-tile__note">{note}</span>
                <strong className="cf-tile__city">{city}</strong>
                <span className="cf-tile__go" aria-hidden="true">
                  Search courses <FaArrowRight />
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>

    <section className="cf-steps" aria-labelledby="cf-steps-title">
      <h2 id="cf-steps-title" className="cf-steps__title">From search to first tee</h2>
      <ol className="cf-steps__list">
        <li>
          <span className="cf-steps__icon" aria-hidden="true"><FaSearchLocation /></span>
          <strong>Search a city</strong>
          <span>Courses near it, with ratings and a map link.</span>
        </li>
        <li>
          <span className="cf-steps__icon" aria-hidden="true"><FaFlagCheckered /></span>
          <strong>Tap Play here today</strong>
          <span>Your round is created with the course filled in.</span>
        </li>
        <li>
          <span className="cf-steps__icon" aria-hidden="true"><FaListOl /></span>
          <strong>Keep score</strong>
          <span>Hole by hole, totals and handicaps as you go.</span>
        </li>
      </ol>
    </section>
  </>
);

export default CourseFinderStart;
