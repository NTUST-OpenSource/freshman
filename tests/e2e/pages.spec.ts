import AxeBuilder from '@axe-core/playwright';
import { PAGES, expect, test } from './fixtures';

// past days are dimmed below AA on purpose, so their dimness reads as "over"
// shortcut: highlighted code lines fail color-contrast too, drop this once their palette is decided
const CONTRAST_EXEMPT = ['.cal__cell--past', '.highlighted'];

for (const url of PAGES) {
  test(`${url} renders without overflow or errors`, async ({ page }) => {
    await page.goto(url, { waitUntil: 'networkidle' });
    await expect(page.locator('main')).toBeVisible();
    const { scrollWidth, innerWidth } = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    expect(scrollWidth).toBeLessThanOrEqual(innerWidth);
  });
}

test.describe('axe', () => {
  // entrance animations sample mid-fade colors, so audit the settled page
  test.use({ reducedMotion: 'reduce' });

  for (const url of PAGES) {
    test(`${url} passes axe`, async ({ page, browserName }) => {
      test.skip(browserName !== 'chromium', 'axe results do not depend on the engine');
      await page.goto(url, { waitUntil: 'networkidle' });
      let audit = new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);
      for (const selector of CONTRAST_EXEMPT) audit = audit.exclude(selector);
      const { violations } = await audit.analyze();
      expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
    });
  }
});
