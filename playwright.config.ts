import { defineConfig, devices } from '@playwright/test';

const BASE_URL = process.env.BASE_URL ?? 'http://localhost:3000';

/**
 * See TEST_PLAN.md §3 for the reasoning behind this layout.
 * https://playwright.dev/docs/test-configuration
 */
export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI ? [['html', { open: 'never' }], ['github']] : 'html',

  use: {
    baseURL: BASE_URL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },

  projects: [
    // API tests: no browser, uses the `request` fixture.
    {
      name: 'api',
      testMatch: 'api/**/*.spec.ts',
    },

    // Desktop browsers: UI, security, a11y. Mobile-only tests are left to the `mobile` project.
    ...(['Desktop Chrome', 'Desktop Firefox', 'Desktop Safari'] as const).map((device, i) => ({
      name: ['chromium', 'firefox', 'webkit'][i],
      testMatch: ['ui/**/*.spec.ts', 'security/**/*.spec.ts', 'a11y/**/*.spec.ts'],
      grepInvert: /@mobile/,
      use: { ...devices[device] },
    })),

    // Mobile layout checks: only tests tagged @mobile.
    {
      name: 'mobile',
      testMatch: 'ui/**/*.spec.ts',
      grep: /@mobile/,
      use: { ...devices['Pixel 7'] },
    },

    // Visual regression: Chromium only, so screenshots stay consistent.
    {
      name: 'visual',
      testMatch: 'visual/**/*.spec.ts',
      use: { ...devices['Desktop Chrome'] },
    },
  ],

  // Starts the app under test (../awesome-pizza) unless one is already running.
  // In CI the workflow must check out awesome-pizza next to this repo first.
  webServer: {
    command: 'npm start',
    cwd: process.env.APP_DIR ?? '../awesome-pizza',
    url: BASE_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
