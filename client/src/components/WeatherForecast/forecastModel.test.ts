import { describe, expect, it } from 'vitest';
import { FORECAST_DAYS, toForecastCards, type ForecastDayData } from './forecastModel';

const day = (overrides: Partial<ForecastDayData> = {}): ForecastDayData => ({
  date: '2026-12-22',
  label: 'Tue, Dec 22',
  weather: [{ main: 'Rain', description: 'rain', icon: '10d' }],
  tempMax: 38.4,
  tempMin: 30.2,
  precipitation: 5.1,
  precipChance: 80,
  windSpeed: 17.2,
  humidity: 88,
  ...overrides,
});

describe('forecast day cards', () => {
  it('asks for at least a week', () => {
    expect(FORECAST_DAYS).toBeGreaterThanOrEqual(7);
  });

  it('shows the Weather App details per day in °F, plus high, low and rain chance', () => {
    expect(toForecastCards([day()], true)).toEqual([
      {
        date: '2026-12-22',
        weekday: 'Tue',
        monthDay: 'Dec 22',
        main: 'Rain',
        description: 'rain',
        high: 38,
        low: 30,
        rainChance: '80%',
        wind: '17 mph',
        humidity: '88%',
      },
    ]);
  });

  it('converts to °C and km/h with the °C toggle', () => {
    const [card] = toForecastCards([day()], false);
    expect(card.high).toBe(4);
    expect(card.low).toBe(-1);
    expect(card.wind).toBe('28 km/h');
  });

  it('hides a missing reading instead of showing zero', () => {
    const [card] = toForecastCards([day({ precipChance: null, humidity: null, windSpeed: null })], true);
    expect(card.rainChance).toBeNull();
    expect(card.humidity).toBeNull();
    expect(card.wind).toBeNull();
  });

  it('has no cards when the server sent no forecast', () => {
    expect(toForecastCards(undefined, true)).toEqual([]);
  });
});
