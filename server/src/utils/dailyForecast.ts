// server/src/utils/dailyForecast.ts
// The multi-day forecast for the Weather page.
//
// Reused from my Weather App (https://github.com/PHTMGatt/09-Weather-App), the forecast logic in
// server/src/service/weatherService.ts (buildForecastArray): one reading per *local* calendar day,
// starting the day after today, labelled in the place's own timezone ("Tue, Dec 23"), carrying the
// same per-day details (conditions, temperature, wind, humidity). The Weather App reads OpenWeather's
// 3-hour slots and picks the one closest to local noon; Fairway's provider (Open-Meteo, free, no key)
// already reports whole local days, so that pick becomes a direct read and adds highs, lows and the
// chance of rain.

export const FORECAST_DAYS_DEFAULT = 10;
export const FORECAST_DAYS_MAX = 15; // the provider gives 16 days including today

export interface DailyForecastDay {
  date: string;
  label: string;
  weatherCode: number;
  tempMax: number;
  tempMin: number;
  precipitation: number | null;
  precipChance: number | null;
  windSpeed: number | null;
  humidity: number | null;
}

export interface DailyPayload {
  time?: unknown;
  weather_code?: unknown;
  temperature_2m_max?: unknown;
  temperature_2m_min?: unknown;
  precipitation_sum?: unknown;
  precipitation_probability_max?: unknown;
  wind_speed_10m_max?: unknown;
  relative_humidity_2m_mean?: unknown;
}

/** Daily fields to ask Open-Meteo for. */
export const DAILY_FORECAST_FIELDS = [
  'weather_code',
  'temperature_2m_max',
  'temperature_2m_min',
  'precipitation_sum',
  'precipitation_probability_max',
  'wind_speed_10m_max',
  'relative_humidity_2m_mean',
].join(',');

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const providerNumber = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;

const at = (values: unknown, index: number): number | null =>
  Array.isArray(values) ? providerNumber(values[index]) : null;

/** `?days=` as a whole number of days, or null when absent or not a number. */
export const parseForecastDays = (value: unknown): number | null => {
  if (typeof value !== 'string' || !/^\d{1,2}$/.test(value.trim())) return null;
  const days = Number(value.trim());
  if (days < 1) return null;
  return Math.min(days, FORECAST_DAYS_MAX);
};

/** "Tue, Dec 23" for a local calendar date, the Weather App's card title format. */
export const formatDayLabel = (isoDate: string): string =>
  new Date(`${isoDate}T12:00:00Z`).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });

/**
 * One entry per local day after `today` (the place's own date), at most `days` of them. A day
 * without its conditions or temperatures is skipped rather than shown as zeros.
 */
export const dailyForecast = (
  daily: DailyPayload | null | undefined,
  today: string,
  days: number = FORECAST_DAYS_DEFAULT
): DailyForecastDay[] => {
  if (!daily || !Array.isArray(daily.time)) return [];
  const result: DailyForecastDay[] = [];

  daily.time.forEach((date, index) => {
    if (result.length >= days) return;
    if (typeof date !== 'string' || !ISO_DATE.test(date) || date <= today) return;

    const weatherCode = at(daily.weather_code, index);
    const tempMax = at(daily.temperature_2m_max, index);
    const tempMin = at(daily.temperature_2m_min, index);
    if (weatherCode === null || tempMax === null || tempMin === null) return;

    result.push({
      date,
      label: formatDayLabel(date),
      weatherCode,
      tempMax,
      tempMin,
      precipitation: at(daily.precipitation_sum, index),
      precipChance: at(daily.precipitation_probability_max, index),
      windSpeed: at(daily.wind_speed_10m_max, index),
      humidity: at(daily.relative_humidity_2m_mean, index),
    });
  });

  return result;
};
