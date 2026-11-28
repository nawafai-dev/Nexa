import { defineConfig, devices } from '@playwright/test';

const baseURL =
  process.env.E2E_BETA_BASE_URL || 'https://staging.example.invalid';

export default defineConfig({
  testDir: './tests/e2e/nexa',
  timeout: 180_000,
  expect: { timeout: 15_000 },
  retries: process.env.CI ? 1 : 0,
  reporter: [
    ['html', { outputFolder: 'playwright-report/beta', open: 'never' }],
  ],
  use: {
    baseURL,
    headless: true,
    ignoreHTTPSErrors: false,
    trace: 'retain-on-first-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'beta-desktop-en-ar', use: { ...devices['Desktop Chrome'] } },
    { name: 'beta-mobile-en-ar', use: { ...devices['iPhone 13'] } },
  ],
});
