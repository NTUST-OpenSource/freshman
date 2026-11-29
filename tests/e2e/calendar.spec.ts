import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures';

const shown = (page: Page) => page.locator('#cal-pop.cal__pop--show');
const tabStop = (page: Page) => page.locator('.cal__cell--event[tabindex="0"]');

async function centre(day: Locator) {
  // scroll events land on the next frame and would close a preview opened before them
  await day.evaluate(
    (el) =>
      new Promise((done) => {
        el.scrollIntoView({ block: 'center', behavior: 'instant' });
        requestAnimationFrame(() => requestAnimationFrame(done));
      }),
  );
  const box = (await day.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

async function dayWithLink(page: Page) {
  const date = await page.evaluate(() => {
    const data = JSON.parse(document.getElementById('cal-data')!.textContent!) as Record<string, { l: string[] }[]>;
    return [...document.querySelectorAll<HTMLElement>('.cal__month:not([hidden]) .cal__cell--event')]
      .map((c) => c.dataset.date!)
      .find((k) => data[k]!.some((e) => e.l.length));
  });
  return page.locator(`[data-date="${date}"]`);
}

// the calendar slides in, so coordinates read before cal-in ends go stale
async function settle(page: Page) {
  await expect(tabStop(page)).toHaveCount(1);
  await page.locator('aside.cal').evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
}

test.beforeEach(async ({ page }) => {
  // the display window and the next event move with the date
  await page.clock.setFixedTime(new Date('2026-11-29T04:00:00Z'));
  await page.goto('/');
  await settle(page);
});

test.describe('pointer', () => {
  test.skip(({ hasTouch }) => hasTouch, 'touch devices have no hover');

  test('hover previews, the popup keeps it, leaving closes it', async ({ page }) => {
    const day = tabStop(page);
    const at = await centre(day);
    await page.mouse.move(at.x, at.y);
    await expect(shown(page)).toBeVisible();
    await expect(day).toHaveAttribute('aria-expanded', 'true');

    const box = (await shown(page).boundingBox())!;
    const vw = page.viewportSize()!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(vw.width);
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 4 });
    await page.waitForTimeout(300);
    await expect(shown(page)).toBeVisible();

    await page.mouse.move(2, 2);
    await expect(shown(page)).toBeHidden();
    await expect(day).toHaveAttribute('aria-expanded', 'false');
  });

  test('click pins, a second click or a click outside closes', async ({ page }) => {
    const at = await centre(tabStop(page));
    await page.mouse.click(at.x, at.y);
    await page.mouse.move(2, 2);
    await page.waitForTimeout(400);
    await expect(shown(page)).toBeVisible();

    await page.mouse.click(at.x, at.y);
    await expect(shown(page)).toBeHidden();
    await page.mouse.move(at.x + 3, at.y + 2);
    await page.waitForTimeout(300);
    await expect(shown(page)).toBeHidden();

    await page.mouse.click(at.x, at.y + 60);
    await page.mouse.click(at.x, at.y);
    await expect(shown(page)).toBeVisible();
    await page.mouse.click(5, 300);
    await expect(shown(page)).toBeHidden();
  });

  test('a wheel scroll closes a hover preview', async ({ page }) => {
    const at = await centre(tabStop(page));
    await page.mouse.move(at.x, at.y);
    await expect(shown(page)).toBeVisible();
    await page.mouse.wheel(0, 240);
    await expect(shown(page)).toBeHidden();
  });

  test('a pinned popup follows its day and closes under the month title', async ({ page }) => {
    const day = tabStop(page);
    const at = await centre(day);
    await page.mouse.click(at.x, at.y);
    await expect(shown(page)).toBeVisible();
    // the day scales and the popup slides in, so measure once both transitions end
    const mid = async (l: Locator) => {
      await l.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
      const box = (await l.boundingBox())!;
      return box.y + box.height / 2;
    };
    const dayBefore = await mid(day);
    const popBefore = await mid(shown(page));
    await page.locator('#cal-scroll').evaluate((s) => s.scrollBy({ top: 40, behavior: 'instant' }));
    await expect.poll(async () => dayBefore - (await mid(day))).toBeGreaterThan(30);
    const dayMoved = dayBefore - (await mid(day));
    await expect.poll(async () => Math.abs(popBefore - (await mid(shown(page))) - dayMoved)).toBeLessThanOrEqual(3);

    await day.evaluate((el) => {
      const s = document.getElementById('cal-scroll')!;
      const title = el.closest('.cal__month')!.querySelector<HTMLElement>('.cal__month-title')!.offsetHeight;
      const r = el.getBoundingClientRect();
      s.scrollBy({ top: r.top + r.height / 2 - s.getBoundingClientRect().top - title / 2, behavior: 'instant' });
    });
    await expect(shown(page)).toBeHidden();
  });

  test('still works after leaving the page and coming back', async ({ page }) => {
    await page.locator('a.landing__cta').first().click();
    await expect(page).toHaveURL(/\/article\//);
    await page.goBack();
    await expect(page).toHaveURL(/\/$/);
    await settle(page);
    const at = await centre(tabStop(page));
    await page.mouse.move(at.x, at.y);
    await expect(shown(page)).toBeVisible();
    await expect(page.locator('#cal-pop')).toHaveCount(1);
  });
});

test.describe('keyboard', () => {
  test('one tab stop, arrows move between event days, Escape returns focus', async ({ page, browserName }) => {
    test.skip(browserName === 'webkit', 'WebKit on macOS skips buttons when tabbing by default');
    const day = tabStop(page);
    for (let i = 0; i < 15 && !(await day.evaluate((el) => el === document.activeElement)); i++) {
      await page.keyboard.press('Tab');
    }
    await expect(day).toBeFocused();
    await expect(shown(page)).toBeVisible();
    const first = await day.getAttribute('data-date');
    const firstTitle = await page.locator('#cal-pop-date').textContent();

    await page.keyboard.press('ArrowRight');
    const next = page.locator('.cal__cell--event:focus');
    await expect(next).not.toHaveAttribute('data-date', first!);
    expect((await next.getAttribute('data-date'))! > first!).toBe(true);
    await expect(page.locator('#cal-pop-date')).not.toHaveText(firstTitle!);

    await page.keyboard.press('ArrowLeft');
    await expect(page.locator(`[data-date="${first}"]`)).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('#cal-pop')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(shown(page)).toBeHidden();
    await expect(page.locator(`[data-date="${first}"]`)).toBeFocused();

    await page.keyboard.press('Tab');
    await expect(shown(page)).toBeHidden();
    await page.keyboard.press('Shift+Tab');
    await expect(page.locator(`[data-date="${first}"]`)).toBeFocused();
  });

  test('Enter opens a day whose links are reachable and Shift+Tab goes back', async ({ page, browserName }) => {
    test.skip(browserName === 'webkit', 'WebKit on macOS skips links when tabbing by default');
    const day = await dayWithLink(page);
    await day.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await page.keyboard.press('Shift');
    await day.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#cal-pop')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.locator('#cal-pop .cal__ev-link').first()).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(day).toBeFocused();
    await expect(shown(page)).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(shown(page)).toBeHidden();
  });

  test('a focused day keeps its preview when a resting pointer leaves', async ({ page, hasTouch }) => {
    test.skip(hasTouch, 'touch devices have no hover');
    const day = tabStop(page);
    const at = await centre(day);
    await page.mouse.move(at.x, at.y);
    await page.keyboard.press('Shift');
    await day.focus();
    await page.mouse.move(2, at.y, { steps: 4 });
    await page.waitForTimeout(400);
    await expect(shown(page)).toBeVisible();
  });
});

test.describe('touch', () => {
  test.skip(({ hasTouch }) => !hasTouch, 'needs a touch screen');

  for (const width of [375, 320]) {
    test(`tap opens, fits ${width}px, and a second tap or a tap outside closes`, async ({ page }) => {
      await page.setViewportSize({ width, height: 740 });
      const day = tabStop(page);
      const at = await centre(day);
      await page.touchscreen.tap(at.x, at.y);
      await page.waitForTimeout(500);
      await expect(shown(page)).toBeVisible();

      await page.evaluate(() => {
        const li = document.querySelector('#cal-pop-list li')!;
        li.querySelector('.cal__ev-title')!.textContent = '超長事件標題'.repeat(12) + 'unbroken'.repeat(12);
        const a = document.createElement('a');
        a.className = 'cal__ev-link';
        a.textContent = 'subdomain.very-long-hostname-for-overflow-testing.ntust.edu.tw';
        li.appendChild(a);
      });
      const fit = await page.evaluate(() => {
        const pop = document.getElementById('cal-pop')!;
        const r = pop.getBoundingClientRect();
        return {
          left: r.left,
          right: r.right,
          scroll: pop.scrollWidth - pop.clientWidth,
          page: document.documentElement.scrollWidth,
        };
      });
      expect(fit.left).toBeGreaterThanOrEqual(0);
      expect(fit.right).toBeLessThanOrEqual(width);
      expect(fit.scroll).toBeLessThanOrEqual(0);
      expect(fit.page).toBeLessThanOrEqual(width);

      const again = await centre(day);
      await page.touchscreen.tap(again.x, again.y);
      await expect(shown(page)).toBeHidden();
      await page.touchscreen.tap(again.x, again.y);
      await expect(shown(page)).toBeVisible();
      await page.touchscreen.tap(8, 8);
      await expect(shown(page)).toBeHidden();
    });
  }
});

test.describe('today', () => {
  for (const timezoneId of ['Asia/Taipei', 'America/Los_Angeles', 'Pacific/Kiritimati']) {
    test.describe(timezoneId, () => {
      test.use({ timezoneId });

      test('today is the Taipei date', async ({ page }) => {
        await page.clock.setFixedTime(new Date('2026-11-29T20:00:00Z'));
        await page.reload();
        await expect(page.locator('.cal__cell--today')).toHaveAttribute('data-date', '2026-11-30');
      });
    });
  }
});
