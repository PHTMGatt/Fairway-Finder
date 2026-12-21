import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dist } from './helpers.mjs';

const { dailyForecast, formatDayLabel, parseForecastDays } = await dist('utils/dailyForecast.js');

const daily = {
  time: ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24'],
  weather_code: [3, 61, null, 0],
  temperature_2m_max: [34, 38, 40, 31],
  temperature_2m_min: [25, 30, 33, 20],
  precipitation_sum: [0, 5.1, 0, 0],
  precipitation_probability_max: [10, 80, 5, 0],
  wind_speed_10m_max: [9, 17, 6, 4],
  relative_humidity_2m_mean: [70, 88, 75, 60],
};

test('starts the day after the place\'s own today, like the Weather App', () => {
  const days = dailyForecast(daily, '2026-12-21', 10);
  assert.deepEqual(days.map((d) => d.date), ['2026-12-22', '2026-12-24']);
});

test('carries the per-day details and a local day label', () => {
  const [tomorrow] = dailyForecast(daily, '2026-12-21', 10);
  assert.deepEqual(tomorrow, {
    date: '2026-12-22',
    label: 'Tue, Dec 22',
    weatherCode: 61,
    tempMax: 38,
    tempMin: 30,
    precipitation: 5.1,
    precipChance: 80,
    windSpeed: 17,
    humidity: 88,
  });
});

test('skips a day with missing conditions instead of showing zeros', () => {
  const dates = dailyForecast(daily, '2026-12-21', 10).map((d) => d.date);
  assert.ok(!dates.includes('2026-12-23'));
});

test('stops at the number of days asked for', () => {
  assert.equal(dailyForecast(daily, '2026-12-20', 2).length, 2);
});

test('reads ?days= as a whole number, capped at the provider window', () => {
  assert.equal(parseForecastDays('7'), 7);
  assert.equal(parseForecastDays('99'), 15);
  assert.equal(parseForecastDays('0'), null);
  assert.equal(parseForecastDays('abc'), null);
  assert.equal(parseForecastDays(undefined), null);
});

test('labels a date by its own calendar day in any server timezone', () => {
  assert.equal(formatDayLabel('2026-12-25'), 'Fri, Dec 25');
});
