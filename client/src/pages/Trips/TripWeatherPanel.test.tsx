import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { WeatherData } from '../../utils/weatherApi';
import TripWeatherPanel from './TripWeatherPanel';
import { useTripWeather } from './useTripWeather';

vi.mock('./useTripWeather', () => ({ useTripWeather: vi.fn() }));

const body: WeatherData = {
  name: 'Austin',
  main: { temp: 71.4, humidity: 40 },
  weather: [{ description: 'clear sky' }],
  wind: { speed: 6 },
};

const forecast = {
  date: '2026-12-05',
  weather: [{ description: 'rain' }],
  tempMax: 64,
  tempMin: 48,
  precipitation: 2,
  windSpeed: 12,
};

/** The panel's visible text for a provider body, including incomplete ones. */
const render = (data: unknown) => {
  vi.mocked(useTripWeather).mockReturnValue({
    data: data as WeatherData,
    loading: false,
    error: '',
    city: '',
    setCity: vi.fn(),
    submitCity: vi.fn(),
    searchCity: vi.fn(),
    missingCity: false,
    dismissMissingCity: vi.fn(),
  });
  const html = renderToStaticMarkup(<TripWeatherPanel />);
  return html.replace(/<!-- -->/g, '');
};

const chips = (data: unknown) =>
  [...render(data).matchAll(/<span class="ff-chip__label">(.*?)<\/span>/g)].map((match) => match[1]);

describe('TripWeatherPanel readings', () => {
  it('keeps normal values and units', () => {
    expect(chips(body)).toEqual(['0 in', '40%', '6 mph']);
    expect(render(body)).toContain('71°F');
  });

  it('keeps a real zero', () => {
    const data = { ...body, main: { temp: 71.4, humidity: 0 }, wind: { speed: 0 } };
    expect(chips(data)).toEqual(['0 in', '0%', '0 mph']);
  });

  it.each([undefined, null, NaN, Infinity, -1, 101, '40'])('marks humidity %s as unavailable', (humidity) => {
    const data = { ...body, main: { temp: 71.4, humidity } };
    expect(chips(data)).toEqual(['0 in', 'Humidity: Unavailable', '6 mph']);
  });

  it.each([undefined, null, NaN, Infinity, -1, '5'])('marks wind %s as unavailable', (speed) => {
    expect(chips({ ...body, wind: { speed } })).toEqual(['0 in', '40%', 'Wind: Unavailable']);
  });

  it.each(['rain', 'snow'])('marks a %s block without a number as unavailable', (kind) => {
    const data = { ...body, [kind]: { '1h': null } };
    expect(chips(data)).toEqual(['Precipitation: Unavailable', '40%', '6 mph']);
  });

  it('keeps zero rain', () => {
    expect(chips({ ...body, rain: { '1h': 0 } })).toEqual(['0 in', '40%', '6 mph']);
  });

  it('keeps the forecast wind unit, including zero', () => {
    expect(chips({ ...body, forecast })).toEqual(['0.08 in', '12 mph max']);
    expect(chips({ ...body, forecast: { ...forecast, windSpeed: 0 } })).toEqual(['0.08 in', '0 mph max']);
  });

  it.each([undefined, null, -1])('marks forecast wind %s as unavailable', (windSpeed) => {
    const data = { ...body, forecast: { ...forecast, windSpeed } };
    expect(chips(data)).toEqual(['0.08 in', 'Wind: Unavailable']);
  });
});

describe('TripWeatherPanel missing sections', () => {
  it('survives a missing wind section', () => {
    expect(chips({ ...body, wind: undefined })).toEqual(['0 in', '40%', 'Wind: Unavailable']);
  });

  it('survives a missing main section', () => {
    const data = { ...body, main: undefined };
    expect(chips(data)).toEqual(['0 in', 'Humidity: Unavailable', '6 mph']);
    expect(render(data)).toContain('Temp unavailable');
    expect(render(data)).not.toContain('NaN');
  });

  it.each([undefined, null, []])('survives a condition list of %s', (weather) => {
    expect(render({ ...body, weather })).toContain('Current conditions');
  });

  it('shows a below-zero temperature as a real reading', () => {
    expect(render({ ...body, main: { temp: -4, humidity: 40 } })).toContain('-4°F');
  });
});
