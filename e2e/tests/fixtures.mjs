import { randomInt } from 'node:crypto';
import { test as base, expect } from '@playwright/test';

export const test = base.extend({
  // Guest sessions are limited to 3 an hour per address, so each test plays from its own.
  extraHTTPHeaders: async ({}, use) => {
    await use({ 'x-forwarded-for': `10.${randomInt(250)}.${randomInt(250)}.${randomInt(1, 250)}` });
  },
  // Every page in every test must be free of crashes, console errors and blocked content.
  problems: [
    async ({ page }, use) => {
      const problems = [];
      page.on('pageerror', (error) => problems.push(`crash: ${error.message}`));
      page.on('console', (message) => {
        if (message.type() === 'error') problems.push(`console: ${message.text()}`);
      });
      await use(problems);
      expect(problems).toEqual([]);
    },
    { auto: true },
  ],
});
export { expect };

export const COURSES = [
  { place_id: 'osm-1', name: 'Pine Hollow Golf Club', address: '100 Fairway Dr, Ann Arbor, MI', rating: 4.6, location: { lat: 42.28, lng: -83.74 } },
  { place_id: 'osm-2', name: 'Lakeside Links', address: '22 Shore Rd, Ypsilanti, MI', location: { lat: 42.24, lng: -83.61 } },
];

const SKIES = [
  { main: 'Clear', description: 'clear sky', icon: '01d' },
  { main: 'Clouds', description: 'partly cloudy', icon: '03d' },
  { main: 'Rain', description: 'rain', icon: '10d' },
];
const WEATHER = {
  name: 'Ann Arbor, Michigan',
  main: { temp: 71.6, humidity: 52 },
  weather: [SKIES[0]],
  wind: { speed: 8.4 },
  forecastStatus: 'outside-window',
  forecast: null,
  daily: Array.from({ length: 10 }, (_, i) => {
    const date = new Date(Date.UTC(2027, 5, 1 + i));
    return {
      date: date.toISOString().slice(0, 10),
      label: date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }),
      weather: [SKIES[i % 3]],
      tempMax: 74 + i,
      tempMin: 55 + i,
      precipitation: i % 3 === 2 ? 0.2 : 0,
      precipChance: i * 9,
      windSpeed: 6 + i,
      humidity: 50 + i,
    };
  }),
};

/** Weather and course providers answer from here: tests must not depend on other people's servers. */
export const stubProviders = async (page) => {
  await page.route('**/api/courses?**', (route) => route.fulfill({ json: COURSES }));
  await page.route('**/api/golf/**', (route) => route.fulfill({ json: { courses: [] } }));
  await page.route('**/api/locations/suggest?**', (route) => route.fulfill({ json: [] }));
  await page.route('**/api/weather?**', (route) => route.fulfill({ json: WEATHER }));
};

export const openSampleRound = async (page) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'See a sample round' }).click();
  await page.waitForURL(/\/trip\/\w+/);
  await expect(page.getByRole('button', { name: 'Alex: one more on hole 18' })).toBeVisible();
};
