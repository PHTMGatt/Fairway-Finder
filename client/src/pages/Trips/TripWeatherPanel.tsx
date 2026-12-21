// client/src/pages/Trips/TripWeatherPanel.tsx
import React from 'react';
import { WiRain, WiRaindrops, WiStrongWind } from 'react-icons/wi';
import Notice from '../../components/ui/Notice';
import { Button, Chip, Field, Panel } from '../../components/ui/primitives';
import LocationAutocomplete from '../../components/LocationAutocomplete/LocationAutocomplete';
import { PersistedTripCourse } from './tripDetailsCourse';
import { WeatherData } from '../../utils/weatherApi';
import { formatPrecipitation, formatReading, precipitationReading, reading } from '../Weather/weatherConditions';
import { useTripWeather } from './useTripWeather';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const displayDate = (value: string) => {
  if (!ISO_DATE.test(value)) return value;
  return new Date(`${value}T12:00:00`).toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
};

// Chips carry only an icon, so a missing reading has to say which one it is.
const chipText = (label: string, value: number | null, unit: string) =>
  value === null ? `${label}: ${formatReading(value, unit)}` : formatReading(value, unit);

const Conditions: React.FC<{ weather: WeatherData; tripDate?: string | null }> = ({
  weather,
  tripDate,
}) => {
  const forecast = weather.forecast ?? null;
  const precip = forecast ? forecast.precipitation : precipitationReading(weather);
  // The provider can leave out whole sections, whatever the type says.
  const temp = weather.main?.temp;
  const humidity = reading(weather.main?.humidity, 100);
  const windSpeed = reading(forecast ? forecast.windSpeed : weather.wind?.speed);

  return (
    <div className="trip-details__weather">
      <p className="trip-details__weather-where">
        <strong>{weather.name}</strong>
        <span>
          {forecast
            ? `Trip forecast · ${displayDate(forecast.date)}`
            : weather.weather?.[0]?.description || 'Current conditions'}
        </span>
      </p>
      <p className="trip-details__temperature">
        {forecast
          ? `${Math.round(forecast.tempMax)}° / ${Math.round(forecast.tempMin)}°F`
          : Number.isFinite(temp)
            ? `${Math.round(temp)}°F`
            : 'Temp unavailable'}
      </p>
      <div className="trip-details__chips">
        <Chip icon={<WiRain />}>{precip === null ? chipText('Precipitation', precip, '') : formatPrecipitation(precip, true)}</Chip>
        {!forecast && (
          <Chip icon={<WiRaindrops />}>{chipText('Humidity', humidity, '%')}</Chip>
        )}
        <Chip icon={<WiStrongWind />}>
          {chipText('Wind', windSpeed, forecast ? ' mph max' : ' mph')}
        </Chip>
      </div>
      {weather.forecastStatus === 'outside-window' && tripDate && (
        <p className="trip-details__muted">
          Trip-date forecast becomes available within 16 days. Showing current conditions for now.
        </p>
      )}
    </div>
  );
};

interface TripWeatherPanelProps {
  course?: PersistedTripCourse | null;
  tripDate?: string | null;
}

const TripWeatherPanel: React.FC<TripWeatherPanelProps> = ({ course, tripDate }) => {
  const weather = useTripWeather(course, tripDate);
  const hasSavedLocation = Boolean(course?.location);

  return (
    <Panel title="Weather">
      {weather.loading ? (
        <p className="trip-details__muted" role="status">
          Loading weather…
        </p>
      ) : weather.data ? (
        <Conditions weather={weather.data} tripDate={tripDate} />
      ) : (
        <p className="trip-details__muted">
          {hasSavedLocation
            ? 'Weather is unavailable right now.'
            : 'This older trip has no saved course coordinates yet.'}
        </p>
      )}

      {weather.error && (
        <Notice tone="danger" className="trip-details__alert">
          {weather.error}
        </Notice>
      )}

      <details className="trip-details__override" open={!hasSavedLocation}>
        <summary>{hasSavedLocation ? 'Check another location' : 'Enter a weather location'}</summary>
        {weather.missingCity && (
          <Notice tone="danger" onClose={weather.dismissMissingCity} className="trip-details__alert">
            Please enter a weather location.
          </Notice>
        )}
        <form className="trip-details__weather-form" onSubmit={weather.submitCity}>
          <Field label="Weather location" hideLabel>
            {({ id }) => (
              <LocationAutocomplete
                id={id}
                value={weather.city}
                onChange={weather.setCity}
                onSelect={weather.searchCity}
                placeholder="City, state"
                inputClassName="ff-input"
              />
            )}
          </Field>
          <Button type="submit" variant="secondary" disabled={weather.loading}>
            {weather.loading ? 'Loading…' : 'Update Weather'}
          </Button>
        </form>
      </details>
    </Panel>
  );
};

export default TripWeatherPanel;
