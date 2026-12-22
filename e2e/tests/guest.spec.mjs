// "Guest" on the log-in page: one button, straight into the app, plain words on failure.
import { expect, stubProviders, test } from './fixtures.mjs';

test.beforeEach(({ page }) => stubProviders(page));

test('Guest opens Play as a signed-in guest', async ({ page }) => {
  await page.goto('/login');
  const guest = page.getByRole('button', { name: 'Guest', exact: true });
  const logIn = page.locator('form').getByRole('button', { name: 'Log In' });
  const [a, b] = [await guest.boundingBox(), await logIn.boundingBox()];
  expect(Math.abs(a.width - b.width), 'as wide as Log In').toBeLessThanOrEqual(1);
  expect(Math.abs(a.height - b.height), 'as tall as Log In').toBeLessThanOrEqual(1);
  const opened = [];
  page.on('framenavigated', (frame) => opened.push(new URL(frame.url()).pathname));
  await guest.click();
  await page.waitForURL('**/courses');
  await expect(guest, 'the Log in page is gone').toHaveCount(0);
  await expect(page.getByText('Guest', { exact: true })).toBeVisible();
  await page.waitForLoadState('networkidle');
  expect(new Set(opened), 'straight to Play, not by way of another page').toEqual(new Set(['/courses']));
});

test('a server that is down is explained in plain words', async ({ page, problems }) => {
  await page.goto('/login');
  await page.route('**/graphql', (route) => route.fulfill({ status: 500, body: '' }));
  await page.getByRole('button', { name: 'Guest', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText("The server isn't answering right now. Wait a minute and try again.");
  await page.screenshot({ path: `results/stills/${test.info().project.name}-login-server-down.png`, fullPage: true });
  problems.length = 0; // the browser logs the 500 we asked for
});
