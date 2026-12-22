// The product: open a round, score it, lose signal, finish it.
import { expect, openSampleRound, stubProviders, test } from './fixtures.mjs';

const alex = (page) => page.locator('.scorecard__player', { hasText: 'Alex' });

test.beforeEach(({ page }) => stubProviders(page));

test('a visitor opens the sample round in one tap, scores a hole, and it is saved', async ({ page }) => {
  await openSampleRound(page);
  await expect(alex(page).getByRole('status')).toHaveText('5');
  const saved = page.waitForResponse((r) => r.request().postData()?.includes('UpdateScore') ?? false);
  await page.getByRole('button', { name: 'Alex: one more on hole 18' }).click();
  await expect(alex(page).getByRole('status')).toHaveText('6');
  expect((await (await saved).json()).errors).toBeUndefined();

  await page.reload();
  await expect(alex(page).getByRole('status')).toHaveText('6');
  await expect(alex(page)).toContainText('77 total');
});

test('Finish round ranks the players, lowest score first', async ({ page }) => {
  await openSampleRound(page);
  await page.getByRole('button', { name: 'Finish round' }).click();
  await expect(page.getByRole('heading', { name: 'Round summary' })).toBeVisible();
  const rows = page.locator('.scorecard__finish-row');
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText('Alex');
  await expect(rows.nth(0)).toContainText('76');
  await expect(rows.nth(1)).toContainText('Jordan');
});

test('Start a Round: courses near the phone, then one tap opens the scorecard', async ({ page, context }) => {
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: 42.28, longitude: -83.74 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Start a Round' }).click();
  await expect(page.getByRole('heading', { name: '2 courses near you' })).toBeVisible();
  await page.getByRole('button', { name: 'Play here today' }).first().click();
  await page.waitForURL(/\/trip\/\w+/);
  await expect(page.getByRole('heading', { level: 1, name: 'Pine Hollow Golf Club' })).toBeVisible();
});

// Failed requests while offline are the point of these tests. (With the app's worker on, WebKit also
// lets some provider calls past the stubs, and those have no keys here.) Crashes still fail.
const ignoreFailedRequests = (problems) => {
  const failed = /ERR_INTERNET_DISCONNECTED|Failed to load resource|Load failed|access control checks/;
  problems.splice(0, problems.length, ...problems.filter((p) => !failed.test(p)));
};

test.describe('with no signal', () => {
  test.use({ serviceWorkers: 'allow' });

  test('the round still opens, takes scores, and sends them when the signal is back', async ({ page, context, problems }) => {
    await openSampleRound(page);
    // The app is on the phone once its worker has stored the files this page uses.
    await expect
      .poll(() =>
        page.evaluate(async () => {
          const loaded = performance.getEntriesByType('resource').map((e) => e.name).filter((n) => n.includes('/assets/'));
          const missing = [];
          for (const name of loaded) if (!(await caches.match(name, { ignoreVary: true }))) missing.push(name);
          return loaded.length ? missing : ['nothing loaded yet'];
        })
      )
      .toEqual([]);

    await context.setOffline(true);
    await page.reload();
    await expect(alex(page).getByRole('status')).toHaveText('5');
    await page.getByRole('button', { name: 'Alex: one less on hole 18' }).click();
    await expect(alex(page).getByRole('status')).toHaveText('4');
    await page.reload();
    await expect(alex(page).getByRole('status')).toHaveText('4');

    const sent = page.waitForResponse((r) => r.request().postData()?.includes('UpdateScore') ?? false);
    await context.setOffline(false);
    expect((await (await sent).json()).errors).toBeUndefined();
    await page.evaluate(() => localStorage.removeItem('ff-trip-copy'));
    await page.reload();
    await expect(alex(page)).toContainText('75 total');

    ignoreFailedRequests(problems);
  });

  test('logging out clears the rounds kept on the phone', async ({ page, problems }) => {
    await openSampleRound(page);
    expect(await page.evaluate(() => localStorage.getItem('ff-trip-copy'))).toContain('Fairway Finder Demo Round');
    await page.getByRole('button', { name: /log out/i }).first().click();
    await page.waitForURL('/');
    expect(await page.evaluate(() => localStorage.getItem('ff-trip-copy'))).toBeNull();
    ignoreFailedRequests(problems);
  });
});
