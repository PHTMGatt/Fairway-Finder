// client/src/pages/Courses/CourseFinderStart.tsx
// Look E only: what Play shows before the first search (destination shortcuts and the three steps).
// The tiles run the same city search as the search box. Each has a small drawn landscape for its kind
// of golf (we have no licensed photos of these towns, so no photo pretends to be one).
import React from 'react';
import { FaArrowRight, FaFlagCheckered, FaListOl, FaSearchLocation } from 'react-icons/fa';

export const START_CITIES = [
  { city: 'Myrtle Beach, SC', note: 'Coastal links', tone: 'coast' },
  { city: 'Scottsdale, AZ', note: 'Desert golf', tone: 'desert' },
  { city: 'Pinehurst, NC', note: 'Classic pines', tone: 'pines' },
  { city: 'Traverse City, MI', note: 'Lakes and hills', tone: 'lakes' },
] as const;

type Tone = (typeof START_CITIES)[number]['tone'];

// Simple flat horizons, one per kind of golf; colours come from the tile's CSS.
const scenes: Record<Tone, React.ReactNode> = {
  coast: (
    <>
      <circle className="cf-scene__sun" cx="250" cy="62" r="22" />
      <path className="cf-scene__far" d="M0 118 Q60 108 120 116 T240 112 T320 116 V160 H0Z" />
      <path className="cf-scene__mid" d="M0 132 Q40 124 80 132 T160 132 T240 130 T320 134 V160 H0Z" />
      <path className="cf-scene__near" d="M0 148 Q90 136 180 146 T320 142 V160 H0Z" />
      <path className="cf-scene__flag" d="M214 146 V104 M214 104 L232 110 L214 116" />
    </>
  ),
  desert: (
    <>
      <circle className="cf-scene__sun" cx="78" cy="58" r="24" />
      <path className="cf-scene__far" d="M0 122 H60 L80 96 H132 L150 122 H210 L224 104 H262 L276 122 H320 V160 H0Z" />
      <path className="cf-scene__mid" d="M0 138 Q80 130 160 138 T320 136 V160 H0Z" />
      <path className="cf-scene__near" d="M232 146 V112 M232 126 H220 V116 M232 120 H244 V110" />
      <path className="cf-scene__flag" d="M96 140 V106 M96 106 L114 112 L96 118" />
    </>
  ),
  pines: (
    <>
      <circle className="cf-scene__sun" cx="246" cy="50" r="18" />
      <path className="cf-scene__far" d="M0 124 L18 92 L36 124 L52 84 L70 124 L88 96 L106 124 L124 80 L142 124 L160 100 L178 124 L196 88 L214 124 L232 98 L250 124 L268 86 L286 124 L304 96 L320 124 V160 H0Z" />
      <path className="cf-scene__mid" d="M0 140 Q80 128 160 136 T320 132 V160 H0Z" />
      <path className="cf-scene__flag" d="M150 136 V100 M150 100 L168 106 L150 112" />
    </>
  ),
  lakes: (
    <>
      <circle className="cf-scene__sun" cx="96" cy="64" r="20" />
      <path className="cf-scene__far" d="M0 118 Q70 84 140 110 Q200 88 260 104 Q290 96 320 106 V160 H0Z" />
      <path className="cf-scene__water" d="M0 128 H320 V146 H0Z" />
      <path className="cf-scene__near" d="M0 146 Q90 136 170 144 T320 140 V160 H0Z" />
      <path className="cf-scene__flag" d="M242 142 V106 M242 106 L260 112 L242 118" />
    </>
  ),
};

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
              <svg className="cf-tile__scene" viewBox="0 0 320 160" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">
                {scenes[tone]}
              </svg>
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
