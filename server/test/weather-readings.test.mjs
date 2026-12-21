import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dist } from './helpers.mjs';

const { currentReadings, tripForecastForDate } = await dist('utils/weatherForecast.js');

const current = {
  temperature_2m: 71.4,
  relative_humidity_2m: 40,
  wind_speed_10m: 5,
  precipitation: 1.2,
  weather_code: 61,
};

const daily = {
  time: ['2026-12-05'],
  weather_code: [61],
  temperature_2m_max: [64],
  temperature_2m_min: [48],
  precipitation_sum: [2],
  wind_speed_10m_max: [12],
};

const readings = {
  temp: 71.4,
  humidity: 40,
  windSpeed: 5,
  precipitation: 1.2,
  weatherCode: 61,
};

test('keeps normal current readings', () => {
  assert.deepEqual(currentReadings(current), readings);
});

test('keeps a real zero', () => {
  const zeros = Object.fromEntries(Object.keys(current).map((key) => [key, 0]));
  assert.deepEqual(currentReadings(zeros), {
    temp: 0,
    humidity: 0,
    windSpeed: 0,
    precipitation: 0,
    weatherCode: 0,
  });
});

const unread = {
  temp: null,
  humidity: null,
  windSpeed: null,
  precipitation: null,
  weatherCode: null,
};

test('passes missing current readings through as null', () => {
  assert.deepEqual(currentReadings({}), unread);
});

test('passes null and blank current readings through as null', () => {
  for (const value of [null, '']) {
    const body = Object.fromEntries(Object.keys(current).map((key) => [key, value]));
    assert.deepEqual(currentReadings(body), unread);
  }
});

test('keeps a real zero in the trip forecast', () => {
  const forecast = tripForecastForDate('2026-12-05', { ...daily, precipitation_sum: [0] });
  assert.equal(forecast.precipitation, 0);
});

for (const field of Object.keys(daily).filter((key) => key !== 'time')) {
  test(`has no trip forecast when ${field} is missing or null`, () => {
    for (const values of [[], [null], ['']]) {
      assert.equal(tripForecastForDate('2026-12-05', { ...daily, [field]: values }), null);
    }
  });
}
