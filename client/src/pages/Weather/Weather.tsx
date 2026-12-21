// client/src/pages/Weather/Weather.tsx

import React, { useState, FormEvent } from 'react';
import { WiRain, WiRaindrops, WiStrongWind } from 'react-icons/wi';
import Notice from '../../components/ui/Notice';
import { Button, Field, PageHeader, Panel } from '../../components/ui/primitives';
import ToggleSwitch from '../../components/ToggleSwitch/ToggleSwitch';
import LocationAutocomplete from '../../components/LocationAutocomplete/LocationAutocomplete';
import { useWeather } from '../../utils/useWeather';
import ForecastStrip from '../../components/WeatherForecast/ForecastStrip';
import { FORECAST_DAYS } from '../../components/WeatherForecast/forecastModel';
import { WeatherIcon } from '../../components/WeatherForecast/weatherIcons';
import { formatPrecipitation, formatReading, formatWind, toConditions } from './weatherConditions';
import './Weather.css';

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
    void load({ city: name, days: String(FORECAST_DAYS) });
  };

  const handleSearch = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    searchCity(city);
  };

  const renderIcon = () =>
    weather ? <WeatherIcon main={weather.main} night={weather.iconCode.endsWith('n')} /> : null;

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
          {weather && <ForecastStrip days={data?.daily} imperial={isFahrenheit} />}
        </div>
      </Panel>
    </div>
  );
};

export default Weather;
