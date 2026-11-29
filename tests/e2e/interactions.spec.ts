import { expect, test } from './fixtures';

const deptBlock = '[data-dept-only="csie"]';

test.describe('department picker', () => {
  test('choosing a department shows its blocks and survives navigation and reload', async ({ page }) => {
    await page.goto('/article/prototype/');
    await expect(page.locator(deptBlock)).toBeHidden();

    await page.locator('#dept-btn').click();
    await page.getByRole('option', { name: '資工系' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-dept', 'csie');
    await expect(page.locator('#dept-btn-label')).toHaveText('資工系');
    await expect(page.locator('#dept-menu')).toBeHidden();
    await expect(page.locator(deptBlock)).toBeVisible();

    await page.goto('/article/start/');
    await page.locator('main a[href="/article/course-select/"]').first().click();
    await expect(page).toHaveURL(/\/article\/course-select\/$/);
    await expect(page.locator('html')).toHaveAttribute('data-dept', 'csie');
    await expect(page.locator(deptBlock).first()).toBeVisible();

    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-dept', 'csie');
    await expect(page.locator('#dept-btn-label')).toHaveText('資工系');
  });

  test('the menu works from the keyboard', async ({ page }) => {
    await page.goto('/article/prototype/');
    await page.locator('#dept-btn').focus();
    await page.keyboard.press('ArrowDown');
    await expect(page.locator('#dept-menu')).toBeVisible();
    await expect(page.getByRole('option', { name: '全部' })).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(page.locator('#dept-btn')).toBeFocused();
    await expect(page.locator('#dept-menu')).toBeHidden();
    await expect(page.locator('html')).toHaveAttribute('data-dept', 'csie');

    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Escape');
    await expect(page.locator('#dept-menu')).toBeHidden();
    await expect(page.locator('#dept-btn')).toBeFocused();
  });

  test('the first-visit hint closes for good', async ({ page }) => {
    await page.goto('/article/prototype/');
    await expect(page.locator('#dept-hint')).toBeVisible();
    await page.locator('#dept-hint-close').click();
    await expect(page.locator('#dept-hint')).toBeHidden();
    await page.reload();
    await expect(page.locator('#dept-hint')).toBeHidden();
    await page.locator('#dept-btn').focus();
    await page.keyboard.press('Tab');
    await expect(page.locator('#dept-hint-close')).not.toBeFocused();
  });

  test('an open hint does not fade in again on the next page', async ({ page }) => {
    const hint = page.locator('#dept-hint');
    await page.goto('/article/start/');
    await expect(hint).toHaveClass(/dept-hint--show/);
    await hint.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
    await page.locator('main a[href="/article/course-select/"]').first().click();
    await expect(page).toHaveURL(/\/article\/course-select\/$/);
    expect(await hint.evaluate((el) => el.getAnimations().length)).toBe(0);
  });

  test('a hint dismissed before it appears stays away', async ({ page }) => {
    await page.clock.install();
    await page.goto('/article/prototype/');
    await expect(page.locator('#dept-hint[data-bound]')).toBeAttached();
    await page.keyboard.press('Escape');
    await page.clock.runFor(3000);
    await expect(page.locator('#dept-hint')).toBeHidden();
  });
});

test('the header persists across a client-side navigation', async ({ page }) => {
  await page.goto('/article/start/');
  await page.locator('.site-header').evaluate((el) => ((el as HTMLElement & { mark?: true }).mark = true));
  await page.locator('main a[href="/article/dorm/"]').first().click();
  await expect(page).toHaveURL(/\/article\/dorm\/$/);
  await expect(page.locator('h1')).toBeVisible();
  expect(await page.locator('.site-header').evaluate((el) => (el as HTMLElement & { mark?: true }).mark)).toBe(true);
});

test('the navigation drawer opens and closes on navigation', async ({ page }) => {
  await page.goto('/article/start/');
  await page.getByRole('button', { name: '開啟目錄' }).click();
  const drawer = page.locator('#site-nav');
  await expect(drawer).toBeVisible();
  await drawer.locator('a[href="/article/dorm/"]').click();
  await expect(page).toHaveURL(/\/article\/dorm\/$/);
  await expect(drawer).toBeHidden();
});

test.describe('article content', () => {
  test('tabs switch panels', async ({ page }) => {
    await page.goto('/article/prototype/');
    const tabs = page.locator('.tabs').first();
    const panels = tabs.locator('.tabs__panel');
    await expect(panels.nth(0)).toBeVisible();
    await expect(panels.nth(1)).toBeHidden();
    await tabs.locator('.tabs__label').nth(1).click();
    await expect(panels.nth(0)).toBeHidden();
    await expect(panels.nth(1)).toBeVisible();
  });

  test('a spoiler opens on click', async ({ page }) => {
    await page.goto('/article/prototype/');
    const spoiler = page.locator('details.spoiler').first();
    await expect(spoiler).not.toHaveAttribute('open');
    await spoiler.locator('summary').click();
    await expect(spoiler).toHaveAttribute('open', '');
  });

  test('mermaid diagrams render', async ({ page }) => {
    await page.goto('/article/transportation/');
    await expect(page.locator('pre.mermaid[data-processed] svg[viewBox]').first()).toBeVisible();
    await expect(page.locator('pre.mermaid[data-mermaid-failed]')).toHaveCount(0);
  });

  test('mermaid lays out the same with reduced motion', async ({ page, context }) => {
    const viewBox = (p: typeof page) =>
      p.locator('pre.mermaid[data-processed] svg[viewBox]').first().getAttribute('viewBox');
    await page.goto('/article/transportation/');
    const reduced = await context.newPage();
    await reduced.emulateMedia({ reducedMotion: 'reduce' });
    await reduced.goto('/article/transportation/');
    expect(await viewBox(reduced)).toBe(await viewBox(page));
  });

  test('a YouTube card turns into a privacy-enhanced player', async ({ page }) => {
    await page.route('https://www.youtube-nocookie.com/**', (route) =>
      route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>player</title>' }),
    );
    await page.goto('/article/prototype/');
    const card = page.locator('a.yt[data-yt-id]').first();
    const id = await card.getAttribute('data-yt-id');
    await card.click();
    await expect(page.locator('iframe.yt__iframe').first()).toHaveAttribute(
      'src',
      `https://www.youtube-nocookie.com/embed/${id}?autoplay=1`,
    );
  });

  test('the copy button copies the code without itself', async ({ page, context, browserName }) => {
    test.skip(browserName !== 'chromium', 'only Chromium lets tests grant clipboard access');
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto('/article/prototype/');
    const pre = page.locator('pre.astro-code').first();
    await pre.hover();
    await pre.locator('.code-copy').click();
    await expect(pre.locator('.code-copy')).toHaveClass(/code-copy--done/);
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toBe(await pre.locator('code').textContent());
  });
});

test('unknown paths get the 404 page', async ({ page, consoleErrors }) => {
  const res = await page.goto('/no-such-page/');
  expect(res?.status()).toBe(404);
  const rest = consoleErrors.filter((e) => !/status of 404/.test(e));
  consoleErrors.splice(0, consoleErrors.length, ...rest);
  await expect(page).toHaveTitle(/找不到頁面/);
});
