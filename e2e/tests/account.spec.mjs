// Your account: the login page scripts can't read, a new password, a copy of the data, deleting it all.
import { readFile } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';
import { expect, stubProviders, test } from './fixtures.mjs';

const still = (page, name) => page.screenshot({ path: `results/stills/${test.info().project.name}-${name}.png` });
const accessible = async (page) => {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect.soft(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`)).toEqual([]);
};
const row = (page, name) => page.locator('.account-panel').getByRole('button', { name });
const logIn = async (page, email, password) => {
  await page.goto('/login');
  await page.getByPlaceholder('Email').fill(email);
  await page.getByPlaceholder('Password').fill(password);
  await page.locator('form').getByRole('button', { name: 'Log In' }).click();
  await page.waitForURL('**/saved-trips');
};

test.beforeEach(({ page }) => stubProviders(page));

test('a new password signs out the other device, the data downloads, and deleting removes the login', async ({ page, browser, baseURL, extraHTTPHeaders }) => {
  const email = `${test.info().project.name}-${test.info().retry}@example.com`;
  await logIn(page, email, 'browser-pass-1');
  const other = await browser.newContext({ baseURL, extraHTTPHeaders, serviceWorkers: 'block' });
  try {
    const phone = await other.newPage();
    await stubProviders(phone);
    await logIn(phone, email, 'browser-pass-1');

    const readable = await page.evaluate(() => JSON.stringify([document.cookie, { ...localStorage }, { ...sessionStorage }]));
    expect(readable, 'no login token where a script could read it').not.toMatch(/eyJ|ff_session/);

    await page.goto('/me');
    await row(page, 'Change password').click();
    const dialog = page.getByRole('dialog', { name: 'Change password' });
    await still(page, 'change-password');
    await accessible(page);
    await dialog.getByLabel('Current password').fill('not-my-password');
    await dialog.getByLabel('New password').fill('browser-pass-2');
    await dialog.getByRole('button', { name: 'Change password' }).click();
    await expect(dialog.getByRole('alert')).toHaveText('That is not your current password');
    await dialog.getByLabel('Current password').fill('browser-pass-1');
    await dialog.getByRole('button', { name: 'Change password' }).click();
    await expect(page.getByText('Password changed. Your other devices are signed out.')).toBeVisible();

    await phone.goto('/me');
    await phone.waitForURL('**/login?reason=expired');
  } finally {
    await other.close();
  }

  await row(page, 'Sign out other devices').click();
  await expect(page.getByText('Your other devices are signed out.', { exact: true })).toBeVisible();

  const [download] = await Promise.all([page.waitForEvent('download'), row(page, 'Download my data').click()]);
  expect(JSON.parse(await readFile(await download.path(), 'utf8'))).toMatchObject({ email, trips: [] });

  await row(page, 'Delete account').click();
  const dialog = page.getByRole('dialog', { name: 'Delete account' });
  await still(page, 'delete-account');
  await dialog.getByLabel('Your password').fill('browser-pass-2');
  await dialog.getByRole('button', { name: 'Delete everything' }).click();
  await page.waitForURL('/');
  await expect.poll(() => page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith('ff-')))).toEqual([]);
  await page.goto('/me');
  await page.waitForURL('**/login');
});

test('a guest can delete the demo at once, and sees no password options', async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('button', { name: 'Guest', exact: true }).click();
  await page.waitForURL('**/courses');
  await expect(page.getByRole('button', { name: 'Guest', exact: true }), 'Play has loaded').toHaveCount(0);
  await page.goto('/me');
  await expect(row(page, 'Download my data')).toBeVisible();
  await expect(row(page, 'Change password')).toHaveCount(0);
  await page.locator('.account-panel').scrollIntoViewIfNeeded();
  await still(page, 'guest-account');
  await row(page, 'Delete my guest data now').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete everything' }).click();
  await page.waitForURL('/');
  await expect(page.getByRole('link', { name: 'Log In' }).first()).toBeVisible();
});
