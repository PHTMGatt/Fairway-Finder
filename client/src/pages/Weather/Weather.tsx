// client/src/pages/Weather/Weather.tsx

import React, { useState, FormEvent } from 'react';
import {
  WiDaySunny,
  WiCloudy,
  WiRain,
  WiThunderstorm,
  WiSnow,
  WiFog,
  WiStars,
  WiRaindrops,
  WiStrongWind,
} from 'react-icons/wi';
import Notice from '../../components/ui/Notice';
import { Button, Field, PageHeader, Panel } from '../../components/ui/primitives';
import ToggleSwitch from '../../components/ToggleSwitch/ToggleSwitch';
import LocationAutocomplete from '../../components/LocationAutocomplete/LocationAutocomplete';
import { useWeather } from '../../utils/useWeather';
import { formatPrecipitation, formatReading, formatWind, toConditions } from './weatherConditions';
import './Weather.css';

const iconMap: Record<string, JSX.Element> = {
  Clear: <WiDaySunny className="weather-icon" />,
  Clouds: <WiCloudy className="weather-icon" />,
  Rain: <WiRain className="weather-icon" />,
  Drizzle: <WiRain className="weather-icon" />,
  Thunderstorm: <WiThunderstorm className="weather-icon" />,
  Snow: <WiSnow className="weather-icon" />,
  Mist: <WiFog className="weather-icon" />,
  Smoke: <WiFog className="weather-icon" />,
  Haze: <WiFog className="weather-icon" />,
  Dust: <WiFog className="weather-icon" />,
  Fog: <WiFog className="weather-icon" />,
  Sand: <WiFog className="weather-icon" />,
  Ash: <WiFog className="weather-icon" />,
  Squall: <WiCloudy className="weather-icon" />,
  Tornado: <WiThunderstorm className="weather-icon" />,
};

const fahrenheitToCelsius = (f: number) => Math.round(((f - 32) * 5) / 9);

const Weather: React.FC = () => {
  const [city, setCity] = useState<string>('');
  const [isFahrenheit, setIsFahrenheit] = useState<boolean>(true);
  const { data, loading, error: loadError, load, reset } = useWeather();

  const weather = data ? toConditions(data) : null;
  const error = loadError || (data && !weather ? 'Incomplete weather data' : '');

  const searchCity = (value: string) => {
    const name = value.trim();
    if (!name) {
      reset('Please enter a city name.');
      return;
    }
    reset();
    void load({ city: name });
  };

  const handleSearch = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    searchCity(city);
  };

  const renderIcon = () => {
    if (!weather) return null;
    return weather.iconCode.endsWith('n')
      ? <WiStars className="weather-icon" />
      : iconMap[weather.main] || <WiCloudy className="weather-icon" />;
  };

  const displayTemp = weather == null
    ? null
    : isFahrenheit
      ? Math.round(weather.tempF)
      : fahrenheitToCelsius(weather.tempF);

  return (
    <div className="weather-page">
      <PageHeader title="Check the weather before you tee it up." className="weather-page__header" />

      {/* One wide card: the search row, then the result in the same card. */}
      <Panel title="Weather check" className="weather-page__card">
        <p className="weather-page__desc">
          Search the city near your course or lodging. Trip-specific weather is also available inside each saved trip.
        </p>

        <form className="weather-page__search" onSubmit={handleSearch}>
          <Field label="Weather city" hideLabel>
            {({ id }) => (
              <LocationAutocomplete
                id={id}
                value={city}
                onChange={setCity}
                onSelect={searchCity}
                placeholder="City, state"
                inputClassName="ff-input"
              />
            )}
          </Field>
          <ToggleSwitch
            id="unitToggle"
            checked={isFahrenheit}
            onChange={setIsFahrenheit}
            label={isFahrenheit ? '°F' : '°C'}
          />
          <Button type="submit" disabled={loading}>
            {loading ? 'Checking…' : 'Check Weather'}
          </Button>
        </form>

        {error && (
          <Notice tone="danger" className="weather-page__status">
            <strong>Weather unavailable</strong>
            <span>{error}</span>
          </Notice>
        )}

        {loading && (
          <Notice className="weather-page__status">
            <strong>Checking playing conditions…</strong>
            <span>Looking up the latest available weather for {city.trim() || 'your location'}.</span>
          </Notice>
        )}

        <div aria-live="polite">
          {weather && displayTemp !== null && (
            <div className="weather-result">
              <div className="weather-result__now">
                <div className="weather-result__topline">
                  {renderIcon()}
                  <div>
                    <h2 className="weather-result__city">{weather.name}</h2>
                    <p className="weather-result__desc">{weather.description}</p>
                  </div>
                </div>
                <p className="weather-result__temp">
                  {displayTemp}°<span>{isFahrenheit ? 'F' : 'C'}</span>
                </p>
              </div>

              <div className="weather-result__strip">
                <div className="weather-result__detail">
                  <WiRain aria-hidden="true" />
                  <span>Precipitation</span>
                  <strong>{formatPrecipitation(weather.precipitation, isFahrenheit)}</strong>
                </div>
                <div className="weather-result__detail">
                  <WiRaindrops aria-hidden="true" />
                  <span>Humidity</span>
                  <strong>{formatReading(weather.humidity, '%')}</strong>
                </div>
                <div className="weather-result__detail">
                  <WiStrongWind aria-hidden="true" />
                  <span>Wind</span>
                  <strong>{formatWind(weather.windSpeed, isFahrenheit)}</strong>
                </div>
              </div>
            </div>
          )}
        </div>
      </Panel>
    </div>
  );
};

export default Weather;
