// client/src/utils/weatherApi.ts
// The /api/weather contract, shared by the Weather page and the trip weather panel.

export interface TripForecastData {
  date: string;
  weather: { description: string }[];
  tempMax: number;
  tempMin: number;
  precipitation: number;
  windSpeed: number;
}

import type { ForecastDayData } from '../components/WeatherForecast/forecastModel';

export interface WeatherData {
  name: string;
  main: { temp: number; humidity: number };
  weather: { description: string; main?: string; icon?: string }[];
  wind: { speed: number };
  rain?: { '1h': number };
  snow?: { '1h': number };
  forecastStatus?: 'available' | 'outside-window';
  forecast?: TripForecastData | null;
  /** The next days, when asked for with ?days= (the Weather page). */
  daily?: ForecastDayData[];
}

export const fetchWeather = async (
  params: URLSearchParams | Record<string, string>
): Promise<WeatherData> => {
  const response = await fetch(`/api/weather?${new URLSearchParams(params).toString()}`);
  if (!response.ok) throw new Error(weatherErrorMessage(response.status));
  return response.json();
};

/** Plain-words message for a failed weather lookup, by HTTP status. */
export const weatherErrorMessage = (status?: number): string => {
  if (status === 404) return "We couldn't find that place. Check the spelling, or pick a suggestion from the list.";
  if (status === 400) return 'Type a city (and state) to check the weather.';
  if (status === 429) return 'Too many weather checks just now. Try again in a minute.';
  return "The weather service didn't answer. Try again in a moment.";
};
