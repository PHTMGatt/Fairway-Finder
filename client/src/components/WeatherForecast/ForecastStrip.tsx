// client/src/components/WeatherForecast/ForecastStrip.tsx
// The next days as a row of day cards. Built from my Weather App's forecast cards
// (https://github.com/PHTMGatt/09-Weather-App); see forecastModel.ts.
import React from 'react';
import { ForecastDayData, toForecastCards } from './forecastModel';
import { WeatherIcon } from './weatherIcons';
import './ForecastStrip.css';

interface ForecastStripProps {
  days: ForecastDayData[] | undefined;
  imperial: boolean;
}

const ForecastStrip: React.FC<ForecastStripProps> = ({ days, imperial }) => {
  const cards = toForecastCards(days, imperial);
  if (!cards.length) return null;

  return (
    <section className="forecast-strip" aria-labelledby="forecast-strip-title">
      <h3 id="forecast-strip-title" className="forecast-strip__title">
        Next {cards.length} days
      </h3>
      <ol className="forecast-strip__days">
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
