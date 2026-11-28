import fs from 'node:fs';
import path from 'node:path';
import { test as base, expect } from '@playwright/test';

export const PAGES = fs
  .readdirSync('dist', { recursive: true, encoding: 'utf8' })
  .filter((file) => file.endsWith('index.html'))
  .map((file) => `/${file.split(path.sep).join('/').replace(/index\.html$/, '')}`)
  .sort();

const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64',
);

export const test = base.extend<{ externalImages: void; consoleErrors: string[] }>({
  // a renamed avatar or a network blip would log a load error and fail an unrelated test
  externalImages: [
    async ({ context }, use) => {
      await context.route(/^https:\/\/(i\.ytimg\.com|avatars\.githubusercontent\.com)\//, (route) =>
        route.fulfill({ contentType: 'image/png', body: PIXEL }),
      );
      await use();
    },
    { auto: true },
  ],
  consoleErrors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on('pageerror', (err) => errors.push(err.message));
      page.on('console', (msg) => {
        if (msg.type() === 'error') errors.push(msg.text());
      });
      await use(errors);
      expect(errors).toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
