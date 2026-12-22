// client/src/components/WeatherForecast/ForecastStrip.tsx
// The next days as a row of day cards. Built from my Weather App's forecast cards
// (https://github.com/PHTMGatt/09-Weather-App); see forecastModel.ts.
import React, { useEffect, useRef, useState } from 'react';
import { ForecastDayData, toForecastCards } from './forecastModel';
import { WeatherIcon } from './weatherIcons';
import './ForecastStrip.css';

interface ForecastStripProps {
  days: ForecastDayData[] | undefined;
  imperial: boolean;
}

const ForecastStrip: React.FC<ForecastStripProps> = ({ days, imperial }) => {
  const cards = toForecastCards(days, imperial);
  const rowRef = useRef<HTMLOListElement>(null);
  // Which edges have more cards beyond them: they fade, so the row reads as swipeable.
  const [more, setMore] = useState({ start: false, end: false });

  const measure = () => {
    const row = rowRef.current;
    if (!row) return;
    const maxScroll = row.scrollWidth - row.clientWidth;
    setMore({ start: row.scrollLeft > 4, end: row.scrollLeft < maxScroll - 4 });
  };

  useEffect(() => {
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [cards.length]);

  if (!cards.length) return null;

  return (
    <section className="forecast-strip" aria-labelledby="forecast-strip-title">
      <h3 id="forecast-strip-title" className="forecast-strip__title">
        Next {cards.length} days
      </h3>
      <ol
        ref={rowRef}
        className={`forecast-strip__days${more.start ? ' has-more-start' : ''}${more.end ? ' has-more-end' : ''}`}
        onScroll={measure}
        // When days run off the edge, the arrow keys can scroll to them.
        tabIndex={more.start || more.end ? 0 : undefined}
        aria-labelledby="forecast-strip-title"
      >
        {cards.map((card) => (
          <li key={card.date} className="forecast-day">
            <p className="forecast-day__date">
              <strong>{card.weekday}</strong>
              <span>{card.monthDay}</span>
            </p>
            <WeatherIcon main={card.main} className="forecast-day__icon" />
            <p className="forecast-day__desc">{card.description}</p>
            <p className="forecast-day__temps">
              <strong>{card.high}°</strong>
              <span>
                <span className="ff-visually-hidden">low </span>
                {card.low}°
              </span>
            </p>
            <dl className="forecast-day__details">
              {card.rainChance && (
                <div>
                  <dt>Rain</dt>
                  <dd>{card.rainChance}</dd>
                </div>
              )}
              {card.wind && (
                <div>
                  <dt>Wind</dt>
                  <dd>{card.wind}</dd>
                </div>
              )}
              {card.humidity && (
                <div>
                  <dt>Humidity</dt>
                  <dd>{card.humidity}</dd>
                </div>
              )}
            </dl>
          </li>
        ))}
      </ol>
    </section>
  );
};

export default ForecastStrip;
