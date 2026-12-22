// "Continue as guest" on the log-in page: one button, straight into the app, plain words on failure.
import { expect, stubProviders, test } from './fixtures.mjs';

test.beforeEach(({ page }) => stubProviders(page));

test('continue as guest opens Play as a signed-in guest', async ({ page }) => {
  await page.goto('/login');
  const guest = page.getByRole('button', { name: 'Continue as guest' });
  const logIn = page.locator('form').getByRole('button', { name: 'Log In' });
  const [a, b] = [await guest.boundingBox(), await logIn.boundingBox()];
  expect(Math.abs(a.width - b.width), 'as wide as Log In').toBeLessThanOrEqual(1);
  expect(Math.abs(a.height - b.height), 'as tall as Log In').toBeLessThanOrEqual(1);
  await guest.click();
  await page.waitForURL('**/courses');
  await expect(page.getByText('Guest', { exact: true })).toBeVisible();
});

test('a server that is down is explained in plain words', async ({ page, problems }) => {
  await page.goto('/login');
  await page.route('**/graphql', (route) => route.fulfill({ status: 500, body: '' }));
  await page.getByRole('button', { name: 'Continue as guest' }).click();
  await expect(page.getByRole('alert')).toHaveText("The server isn't answering right now. Wait a minute and try again.");
  await page.screenshot({ path: `results/stills/${test.info().project.name}-login-server-down.png`, fullPage: true });
  problems.length = 0; // the browser logs the 500 we asked for
});
