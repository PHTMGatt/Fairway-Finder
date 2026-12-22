// Every page, on a phone and a desktop: readable by a screen reader, enough contrast, nothing
// wider than the screen, no blocked content. (Console errors fail any test: see fixtures.)
import AxeBuilder from '@axe-core/playwright';
import { expect, openSampleRound, stubProviders, test } from './fixtures.mjs';

const check = async (page, where) => {
  await page.evaluate(() => document.fonts.ready);
  // For looking at, not for comparing: CI keeps these as the "browser-results" artifact.
  const name = `${test.info().project.name}-${where.replace(/\W+/g, '-').replace(/^-|-$/g, '') || 'home'}`;
  await page.screenshot({ path: `results/stills/${name}.png`, fullPage: true });
  const { scrollWidth, clientWidth } = await page.evaluate(() => {
    const { scrollWidth, clientWidth } = document.documentElement;
    return { scrollWidth, clientWidth };
  });
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  const found = violations.map((v) => `${v.id}: ${v.nodes.map((n) => `${n.target} (${n.failureSummary?.split('\n')[1]?.trim()})`).join(' | ')}`);
  expect.soft(found, `${where}: accessibility`).toEqual([]);
  expect.soft(scrollWidth, `${where}: sideways scroll`).toBeLessThanOrEqual(clientWidth);
};

test.beforeEach(({ page }) => stubProviders(page));

for (const [path, heading] of [
  ['/', /Find your next/],
  ['/login', /./],
  ['/signup', /./],
  ['/forgot-password', /./],
  ['/courses', 'Find a course'],
  ['/routing', /first tee/],
  ['/weather', /Check the weather/],
  ['/privacy', 'Privacy'],
  ['/nowhere', /sand trap/],
]) {
  test(`${path} is accessible and fits`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
    await check(page, path);
  });
}

test('results are accessible and fit: courses and the 10-day forecast', async ({ page }) => {
  await page.goto('/courses');
  await page.getByPlaceholder('City, state').fill('Ann Arbor, MI');
  await page.getByRole('button', { name: 'Find Courses' }).click();
  await expect(page.getByRole('heading', { name: '2 courses' })).toBeVisible();
  await check(page, 'course results');

  await page.goto('/weather');
  await page.getByPlaceholder('City, state').fill('Ann Arbor, MI');
  // The city stub knows no cities: the note must not cover the button.
  await expect(page.getByText('No matching US cities')).toBeVisible();
  await page.getByRole('button', { name: 'Check Weather' }).click();
  await expect(page.getByRole('heading', { name: 'Ann Arbor, Michigan' })).toBeVisible();
  await check(page, 'forecast');
});

test('signed-in pages are accessible and fit', async ({ page }) => {
  await openSampleRound(page);
  await check(page, 'round');
  await page.getByRole('tab', { name: 'Full card' }).click();
  await check(page, 'full card');
  await page.getByRole('button', { name: 'Finish round' }).click();
  await check(page, 'summary');
  for (const path of ['/me', '/saved-trips', '/plan-trip', '/handicap']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await check(page, path);
  }
});

test('installs to the home screen and shares with a picture', async ({ page, request }) => {
  await page.goto('/');
  const manifest = await (await request.get(await page.locator('link[rel=manifest]').getAttribute('href'))).json();
  const icon = await page.locator('link[rel="apple-touch-icon"]').getAttribute('href');
  const share = new URL(await page.locator('meta[property="og:image"]').getAttribute('content')).pathname;
  for (const file of [icon, share, ...manifest.icons.map((i) => i.src)]) {
    const response = await request.get(file);
    expect(response.headers()['content-type'], file).toMatch(/^image\/(png|jpeg)/);
  }
});

test('Google Maps is only fetched on Directions, and an old file is a 404', async ({ page, request }) => {
  const google = [];
  page.on('request', (r) => { if (/googleapis|gstatic/.test(r.url())) google.push(r.url()); });
  await page.goto('/', { waitUntil: 'networkidle' });
  expect(google).toEqual([]);
  expect((await request.get('/assets/index-old.js')).status()).toBe(404);
  expect((await request.get('/api/nope')).status()).toBe(404);
});
