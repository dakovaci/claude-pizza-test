import { Page } from '@playwright/test';
import { test, expect } from '../../fixtures/test';
import { BasePage } from '../../pages/BasePage';

const storedTheme = (page: Page) => page.evaluate(() => window.localStorage.getItem('theme'));

/** Checks <html data-theme>, the toggle icon and nothing else. */
const expectTheme = async (target: BasePage, theme: 'dark' | 'light') => {
  const html = target.page.locator('html');
  if (theme === 'dark') {
    await expect(html).toHaveAttribute('data-theme', 'dark');
    await expect(target.themeToggle).toHaveText('☀️');
  } else {
    await expect(html).not.toHaveAttribute('data-theme');
    await expect(target.themeToggle).toHaveText('🌙');
  }
};

test.describe('UI: theme', { tag: '@regression' }, () => {
  test('UI-T-01 the toggle switches between light and dark and saves the choice', async ({ homePage, page }) => {
    await homePage.goto();
    await expectTheme(homePage, 'light');
    expect(await storedTheme(page)).toBeNull();

    await homePage.themeToggle.click();
    await expectTheme(homePage, 'dark');
    expect(await storedTheme(page)).toBe('dark');

    await homePage.themeToggle.click();
    await expectTheme(homePage, 'light');
    expect(await storedTheme(page)).toBe('light');
  });

  test('UI-T-02 the theme is kept after a reload and across pages', async ({ loggedInPage: page, homePage, loginPage, protectedPage }) => {
    await homePage.goto();
    await homePage.themeToggle.click();
    await expectTheme(homePage, 'dark');

    await page.reload();
    await expectTheme(homePage, 'dark');

    // Logged in, so the login page redirects to the staff area: both keep the theme.
    await protectedPage.goto();
    await expect(protectedPage.cards).toHaveCount(4);
    await expectTheme(protectedPage, 'dark');

    // Switch back on the staff area; the home page follows.
    await protectedPage.themeToggle.click();
    await expectTheme(protectedPage, 'light');
    await homePage.goto();
    await expectTheme(homePage, 'light');

    // The login page (logged out) reads the same setting.
    await protectedPage.goto();
    await protectedPage.logoutButton.click();
    await expect(page).toHaveURL(/\/login\.html$/);
    await expectTheme(loginPage, 'light');
    await loginPage.themeToggle.click();
    await expectTheme(loginPage, 'dark');
    await homePage.goto();
    await expectTheme(homePage, 'dark');
  });
});

test(
  'UI-T-04 the toggle works on the staff area when logged out',
  {
    tag: ['@regression', '@known-bug'],
    annotation: { type: 'issue', description: 'D4: the toggle listener is only attached when a token exists (docs/known-issues.md#d4)' },
  },
  async ({ protectedPage }) => {
    test.fail(true, 'D4: clicking the toggle does nothing when logged out');
    await protectedPage.goto();
    await expect(protectedPage.authRequiredMessage).toBeVisible();
    await expectTheme(protectedPage, 'light');

    await protectedPage.themeToggle.click();

    await expectTheme(protectedPage, 'dark');
  },
);
