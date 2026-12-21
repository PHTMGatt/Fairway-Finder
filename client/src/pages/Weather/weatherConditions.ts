// client/src/pages/Weather/weatherConditions.ts
import { WeatherData } from '../../utils/weatherApi';

export interface Conditions {
  tempF: number;
  humidity: number | null;
  precipitation: number | null;
  windSpeed: number | null;
  iconCode: string;
  main: string;
  description: string;
  name: string;
}

/** The provider's value if it is a real number in range, otherwise null. */
export const reading = (value: unknown, max = Number.MAX_VALUE): number | null =>
  typeof value === 'number' && value >= 0 && value <= max ? value : null;

export const formatReading = (value: number | null, unit: string): string =>
  value === null ? 'Unavailable' : `${value}${unit}`;

/** The API sends rain in mm; with °F it reads in inches, like the temperature. */
export const formatPrecipitation = (mm: number | null, imperial: boolean): string => {
  if (mm === null) return 'Unavailable';
  if (!imperial) return `${mm} mm`;
  return mm === 0 ? '0 in' : `${(mm / 25.4).toFixed(2)} in`;
};

/** The API sends wind in mph; with °C it reads in km/h. */
export const formatWind = (mph: number | null, imperial: boolean): string => {
  if (mph === null) return 'Unavailable';
  return imperial ? `${mph} mph` : `${Math.round(mph * 1.609344)} km/h`;
};

/** Rain or snow in mm. No block means none fell; a block without a number is unknown. */
export const precipitationReading = (data: Pick<WeatherData, 'rain' | 'snow'>): number | null => {
  const block = data.rain ?? data.snow;
  return block ? reading(block['1h']) : 0;
};

/** What the Weather page shows, or null when the provider sent an incomplete body. */
export const toConditions = (data: WeatherData): Conditions | null => {
  const now = data.weather?.[0];
  if (!now || data.main?.temp == null) return null;

  return {
    tempF: data.main.temp,
    humidity: reading(data.main.humidity, 100),
    precipitation: precipitationReading(data),
    windSpeed: reading(data.wind?.speed),
    iconCode: now.icon ?? '',
    main: now.main ?? '',
    description: now.description,
    name: data.name,
  };
};
