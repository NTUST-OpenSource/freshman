import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

test.use({ reducedMotion: 'reduce' });

// lazy images decode mid-capture with low-quality scaling, so load and decode them all first
async function settleMedia(page: Page) {
  await page.evaluate(async () => {
    const images = [...document.images];
    for (const img of images) img.loading = 'eager';
    await Promise.all(images.map((img) => img.decode().catch(() => undefined)));
    await document.fonts.ready;
  });
}

test('home page', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-29T04:00:00Z'));
  await page.goto('/', { waitUntil: 'networkidle' });
  await page.locator('aside.cal').evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
  await settleMedia(page);
  // viewport only: a full-page capture grows the dvh-sized calendar and re-runs its observers
  await expect(page).toHaveScreenshot('home.png', { animations: 'disabled', mask: [page.locator('#cal-today')] });
});

// prototype carries every Markdown component the site renders
test('prototype article', async ({ page }) => {
  await page.goto('/article/prototype/', { waitUntil: 'networkidle' });
  await expect(page.locator('pre.mermaid[data-processed] svg[viewBox]').first()).toBeVisible();
  // a first visit shows the department hint after a delay; the baseline has it shown
  await expect(page.locator('#dept-hint')).toHaveClass(/dept-hint--show/);
  await settleMedia(page);
  await expect(page).toHaveScreenshot('prototype.png', {
    fullPage: true,
    animations: 'disabled',
    mask: [page.locator('a.yt'), page.locator('img[src^="http"]')],
  });
});
