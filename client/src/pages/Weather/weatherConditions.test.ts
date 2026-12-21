import { describe, expect, it } from 'vitest';
import { WeatherData } from '../../utils/weatherApi';
import { formatPrecipitation, formatReading, formatWind, toConditions } from './weatherConditions';

const body: WeatherData = {
  name: 'Austin',
  main: { temp: 71.4, humidity: 40 },
  weather: [{ description: 'light rain', main: 'Rain', icon: '10d' }],
  wind: { speed: 5 },
  rain: { '1h': 1.2 },
};

describe('toConditions', () => {
  it('flattens the provider body', () => {
    expect(toConditions(body)).toEqual({
      tempF: 71.4, humidity: 40, precipitation: 1.2, windSpeed: 5,
      iconCode: '10d', main: 'Rain', description: 'light rain', name: 'Austin',
    });
  });

  it.each([undefined, null, NaN, Infinity, -1, '5'])('marks wind %s as unavailable', (speed) => {
    const data = { ...body, wind: { speed } } as unknown as WeatherData;
    expect(toConditions(data)?.windSpeed).toBeNull();
  });

  it.each([undefined, null, NaN, -1, 101, '40'])('marks humidity %s as unavailable', (humidity) => {
    const data = { ...body, main: { temp: 71.4, humidity } } as unknown as WeatherData;
    expect(toConditions(data)?.humidity).toBeNull();
  });

  it('marks wind as unavailable when the wind block is missing', () => {
    const data = { ...body, wind: undefined } as unknown as WeatherData;
    expect(toConditions(data)?.windSpeed).toBeNull();
  });

  it('keeps a real zero', () => {
    const data = { ...body, main: { temp: 71.4, humidity: 0 }, wind: { speed: 0 } };
    expect(toConditions(data)).toMatchObject({ humidity: 0, windSpeed: 0 });
  });

  it.each(['rain', 'snow'])('marks a %s block without a number as unavailable', (kind) => {
    const data = { ...body, rain: undefined, [kind]: { '1h': null } } as unknown as WeatherData;
    expect(toConditions(data)?.precipitation).toBeNull();
  });

  it('keeps zero rain, and counts no rain block as none', () => {
    expect(toConditions({ ...body, rain: { '1h': 0 } })?.precipitation).toBe(0);
    expect(toConditions({ ...body, rain: undefined })?.precipitation).toBe(0);
  });

  it('labels a reading, or says it is unavailable', () => {
    expect(formatReading(0, ' mph')).toBe('0 mph');
    expect(formatReading(40, '%')).toBe('40%');
    expect(formatReading(null, ' mph')).toBe('Unavailable');
  });

  it('is null when there is no condition or temperature', () => {
    expect(toConditions({ ...body, weather: [] })).toBeNull();
    expect(toConditions({} as WeatherData)).toBeNull();
  });
});

describe('units follow the °F / °C switch', () => {
  it('shows rain in inches with °F and in mm with °C', () => {
    expect(formatPrecipitation(10.2, true)).toBe('0.40 in');
    expect(formatPrecipitation(0, true)).toBe('0 in');
    expect(formatPrecipitation(10.2, false)).toBe('10.2 mm');
    expect(formatPrecipitation(null, true)).toBe('Unavailable');
  });

  it('shows wind in mph with °F and in km/h with °C', () => {
    expect(formatWind(9, true)).toBe('9 mph');
    expect(formatWind(10, false)).toBe('16 km/h');
    expect(formatWind(null, false)).toBe('Unavailable');
  });
});
