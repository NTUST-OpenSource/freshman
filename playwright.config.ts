import { defineConfig, devices } from '@playwright/test';

const desktop = { viewport: { width: 1440, height: 900 } };
const phone = { viewport: { width: 375, height: 812 } };
const visual = /visual\.spec\.ts/;

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  snapshotPathTemplate: '{testDir}/__screenshots__/{projectName}/{arg}{ext}',
  use: { baseURL: 'http://127.0.0.1:4399', trace: 'retain-on-failure' },
  webServer: {
    command: 'npx astro preview --ignore-lock --host 127.0.0.1 --port 4399',
    url: 'http://127.0.0.1:4399',
    reuseExistingServer: !process.env.CI,
  },
  projects: [
    { name: 'chromium-desktop', testIgnore: visual, use: { ...devices['Desktop Chrome'], ...desktop } },
    { name: 'chromium-mobile', testIgnore: visual, use: { ...devices['Pixel 7'], ...phone } },
    { name: 'firefox-desktop', testIgnore: visual, use: { ...devices['Desktop Firefox'], ...desktop } },
    { name: 'firefox-mobile', testIgnore: visual, use: { ...devices['Desktop Firefox'], ...phone } },
    { name: 'webkit-desktop', testIgnore: visual, use: { ...devices['Desktop Safari'], ...desktop } },
    { name: 'webkit-mobile', testIgnore: visual, use: { ...devices['iPhone 13'], ...phone } },
    { name: 'visual-desktop', testMatch: visual, use: { ...devices['Desktop Chrome'], ...desktop } },
    { name: 'visual-mobile', testMatch: visual, use: { ...devices['Pixel 7'], ...phone } },
  ],
});
