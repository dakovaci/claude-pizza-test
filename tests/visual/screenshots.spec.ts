import type { Page } from '@playwright/test';
import { test, expect } from '../../fixtures/test';
import { VALID_TOKEN } from '../../utils/test-data';

/**
 * VIS-01: screenshot comparison, Chromium only (the `visual` project).
 *
 * Baselines are stored per platform (`-darwin`, `-linux`). To create or update them:
 *   npx playwright test --project=visual --update-snapshots
 * CI runs on Linux, so it needs `-linux` baselines made on Linux (for example in the
 * Playwright Docker image), or it fails on the first run.
 *
 * Only stable states are captured. The logged-out staff page is left out on purpose,
 * because it shows the D3 bug, and a screenshot would make that look intended.
 */

const waitForImages = (page: Page) =>
  page.waitForFunction(() =>
    Array.from(document.images).every((img) => img.complete && img.naturalWidth > 0),
  );

const setTheme = (page: Page, theme: 'light' | 'dark', token?: string) =>
  page.addInitScript(
    ([t, tok]) => {
      window.localStorage.setItem('theme', t);
      if (tok) window.localStorage.setItem('auth_token', tok);
    },
    [theme, token ?? ''] as const,
  );

const SCREENSHOT = { fullPage: true, maxDiffPixelRatio: 0.01 } as const;

for (const theme of ['light', 'dark'] as const) {
  test.describe(`VIS-01 ${theme} theme`, { tag: '@visual' }, () => {
    test('home page', async ({ page, homePage }) => {
      await setTheme(page, theme);
      await homePage.goto();
      await waitForImages(page);

      await expect(page).toHaveScreenshot(`home-${theme}.png`, SCREENSHOT);
    });

    test('home page with a cart and order details', async ({ page, homePage }) => {
      await setTheme(page, theme);
      await homePage.goto();
      await waitForImages(page);
      await homePage.addToCart({ 'Margherita Pizza': 2, 'BBQ Chicken Pizza': 1 });
      await homePage.customerName.fill('Visual Check');
      // A sample order, read only. Its ID never changes, so nothing needs masking.
      await homePage.lookUpOrder('order-001');
      await expect(homePage.orderDetails).toBeVisible();

      await expect(page).toHaveScreenshot(`home-order-${theme}.png`, {
        ...SCREENSHOT,
        // The toast is mid-animation and on a timer.
        mask: [homePage.notification],
      });
    });

    test('login page', async ({ page, loginPage }) => {
      await setTheme(page, theme);
      await loginPage.goto();

      await expect(page).toHaveScreenshot(`login-${theme}.png`, SCREENSHOT);
    });

    test('login page with an error', async ({ page, loginPage }) => {
      await setTheme(page, theme);
      await loginPage.goto();
      await loginPage.login('user', 'wrong');
      await expect(loginPage.error).toBeVisible();

      await expect(page).toHaveScreenshot(`login-error-${theme}.png`, SCREENSHOT);
    });

    test('staff page, logged in', async ({ page, protectedPage }) => {
      await setTheme(page, theme, VALID_TOKEN);
      await protectedPage.goto();
      await expect(protectedPage.cards).toHaveCount(4);

      await expect(page).toHaveScreenshot(`staff-${theme}.png`, SCREENSHOT);
    });
  });
}
