// server/src/routes/weatherRoutes.ts

import { safeMessage } from '../utils/safeLog.js';
import { Router, Request, Response } from 'express';
import { fetchWithTimeout as fetch } from '../services/http.js';
import {
  currentReadings,
  normalizedForecastDate,
  tripForecastForDate,
} from '../utils/weatherForecast.js';
import {
  DAILY_FORECAST_FIELDS,
  dailyForecast,
  parseForecastDays,
} from '../utils/dailyForecast.js';
import {
  parseWeatherRequest,
  WeatherRequestQuery,
} from '../utils/weatherLocation.js';

const router = Router();

interface GeocodingResult {
  name: string;
  latitude: number;
  longitude: number;
  admin1?: string;
  country_code?: string;
}

interface WeatherCondition {
  main: string;
  description: string;
  icon: string;
}

const weatherCondition = (code: number, isDay: boolean): WeatherCondition => {
  const suffix = isDay ? 'd' : 'n';

  if (code === 0) return { main: 'Clear', description: 'clear sky', icon: `01${suffix}` };
  if (code === 1) return { main: 'Clear', description: 'mainly clear', icon: `02${suffix}` };
  if (code === 2) return { main: 'Clouds', description: 'partly cloudy', icon: `03${suffix}` };
  if (code === 3) return { main: 'Clouds', description: 'overcast', icon: `04${suffix}` };
  if ([45, 48].includes(code)) return { main: 'Fog', description: 'foggy', icon: `50${suffix}` };
  if ([51, 53, 55, 56, 57].includes(code)) return { main: 'Drizzle', description: 'drizzle', icon: `09${suffix}` };
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return { main: 'Rain', description: 'rain', icon: `10${suffix}` };
  if ([71, 73, 75, 77, 85, 86].includes(code)) return { main: 'Snow', description: 'snow', icon: `13${suffix}` };
  if ([95, 96, 99].includes(code)) return { main: 'Thunderstorm', description: 'thunderstorms', icon: `11${suffix}` };

  return { main: 'Clouds', description: 'variable conditions', icon: `03${suffix}` };
};

const geocodeCity = async (city: string): Promise<GeocodingResult | null> => {
  const url = new URL('https://geocoding-api.open-meteo.com/v1/search');
  url.searchParams.set('name', city);
  url.searchParams.set('count', '1');
  url.searchParams.set('language', 'en');
  url.searchParams.set('format', 'json');

  const response = await fetch(url.toString());
  if (!response.ok) {
    throw new Error(`Geocoding request failed with status ${response.status}`);
  }

  const payload: any = await response.json();
  return payload.results?.[0] ?? null;
};

router.get(
  '/weather',
  async (
    req: Request<object, any, object, WeatherRequestQuery>,
    res: Response
  ) => {
    const requested = parseWeatherRequest(req.query);
    if (requested.kind === 'invalid') {
      return res.status(400).json({ error: requested.error });
    }

    try {
      let location: GeocodingResult | null;
      if (requested.kind === 'coordinates') {
        location = {
          name: requested.name,
          latitude: requested.latitude,
          longitude: requested.longitude,
        };
      } else {
        location = await geocodeCity(requested.city);
        if (!location) {
          return res.status(404).json({ error: 'City not found' });
        }
      }

      const requestedDate = normalizedForecastDate(req.query.date);
      const url = new URL('https://api.open-meteo.com/v1/forecast');
      url.searchParams.set('latitude', String(location.latitude));
      url.searchParams.set('longitude', String(location.longitude));
      url.searchParams.set(
        'current',
        'temperature_2m,relative_humidity_2m,precipitation,weather_code,wind_speed_10m,is_day'
      );
      // ?days=N asks for the multi-day forecast (the Weather page); ?date= for one trip day.
      const forecastDays = parseForecastDays(req.query.days);
      if (requestedDate || forecastDays) {
        url.searchParams.set('daily', DAILY_FORECAST_FIELDS);
        url.searchParams.set('forecast_days', requestedDate ? '16' : String(forecastDays! + 1));
      }
      url.searchParams.set('temperature_unit', 'fahrenheit');
      url.searchParams.set('wind_speed_unit', 'mph');
      url.searchParams.set('precipitation_unit', 'mm');
      url.searchParams.set('timezone', 'auto');

      const weatherResponse = await fetch(url.toString());
      if (!weatherResponse.ok) {
        throw new Error(`Weather request failed with status ${weatherResponse.status}`);
      }

      const payload: any = await weatherResponse.json();
      const current = payload.current;
      if (!current) {
        throw new Error('Weather provider returned no current conditions');
      }

      const readings = currentReadings(current);
      // NaN matches no code, so a missing one reads as "variable conditions", not clear sky.
      const condition = weatherCondition(
        readings.weatherCode ?? NaN,
        Number(current.is_day) === 1
      );
      const { precipitation } = readings;
      const tripForecast = requestedDate
        ? tripForecastForDate(requestedDate, payload.daily)
        : null;

      return res.json({
        name: location.name,
        main: {
          temp: readings.temp,
          humidity: readings.humidity,
        },
        weather: [condition],
        wind: {
          speed: readings.windSpeed,
        },
        ...(condition.main === 'Snow'
          ? { snow: { '1h': precipitation } }
          : { rain: { '1h': precipitation } }),
        ...(forecastDays
          ? {
              daily: dailyForecast(
                payload.daily,
                // The place's own date: Open-Meteo reports current.time in local time.
                typeof current.time === 'string' ? current.time.slice(0, 10) : '',
                forecastDays
              ).map(({ weatherCode, ...day }) => ({
                ...day,
                weather: [weatherCondition(weatherCode, true)],
              })),
            }
          : {}),
        ...(requestedDate
          ? {
              forecastStatus: tripForecast ? 'available' : 'outside-window',
              forecast: tripForecast
                ? {
                    date: tripForecast.date,
                    weather: [weatherCondition(tripForecast.weatherCode, true)],
                    tempMax: tripForecast.tempMax,
                    tempMin: tripForecast.tempMin,
                    precipitation: tripForecast.precipitation,
                    windSpeed: tripForecast.windSpeed,
                  }
                : null,
            }
          : {}),
      });
    } catch (err) {
      console.error('Weather proxy failed:', safeMessage(err));
      return res.status(502).json({ error: 'Unable to load weather right now' });
    }
  }
);

export default router;
