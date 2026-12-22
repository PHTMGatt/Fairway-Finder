// The phone nav is the desktop side nav laid flat: same pill on the current page, every label
// whole, thumb-sized targets, and never on top of the end of the page. Upright and sideways.
import { expect, openSampleRound, stubProviders, test } from './fixtures.mjs';

test.beforeEach(({ page }, info) => {
  test.skip(info.project.name === 'desktop', 'the desktop has the side nav');
  return stubProviders(page);
});

test('bottom nav: matches the side nav and covers nothing, upright and sideways', async ({ page }) => {
  await openSampleRound(page);
  for (const [width, height] of [[390, 844], [844, 390], [320, 640]]) {
    await page.setViewportSize({ width, height });
    for (const [path, label] of [['/me', 'Home'], ['/handicap', 'Handicap']]) {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const still = (part) => page.screenshot({ path: `results/stills/nav-${test.info().project.name}-${width}x${height}-${label}${part}.png` });
      await still('');
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await still('-end');
      const nav = await page.evaluate(() => {
        const bar = document.querySelector('.nav-tabs').getBoundingClientRect();
        const items = [...document.querySelectorAll('.nav-tabs__item')];
        const active = document.querySelector('.nav-tabs [aria-current="page"]');
        const footer = document.querySelector('.footer').getBoundingClientRect();
        return {
          active: active.innerText.trim(),
          pill: getComputedStyle(active).backgroundColor,
          icon: getComputedStyle(active.querySelector('svg')).color,
          cut: items.filter((i) => i.lastElementChild.scrollWidth > i.lastElementChild.clientWidth).map((i) => i.innerText),
          smallest: Math.min(...items.flatMap((i) => [i.offsetWidth, i.offsetHeight])),
          clear: bar.top - footer.bottom,
          inside: bar.left >= 0 && bar.right <= document.documentElement.clientWidth && bar.bottom <= window.innerHeight,
        };
      });
      const where = `${path} at ${width}x${height}`;
      expect.soft(nav, where).toMatchObject({ active: label, pill: 'rgba(53, 215, 125, 0.16)', icon: 'rgb(53, 215, 125)', cut: [], inside: true });
      expect.soft(nav.smallest, `${where}: touch size`).toBeGreaterThanOrEqual(44);
      expect.soft(nav.clear, `${where}: end of page is above the bar`).toBeGreaterThanOrEqual(0);
    }
  }
});
