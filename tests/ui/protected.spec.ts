import { test, expect } from '../../fixtures/test';

test.describe('UI: protected area', { tag: '@regression' }, () => {
  test('UI-L-09 without a token it asks the user to log in and shows no data', async ({ protectedPage, page }) => {
    const protectedCalls: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes('/api/protected')) protectedCalls.push(request.url());
    });

    await protectedPage.goto();

    await expect(protectedPage.authRequiredMessage).toBeVisible();
    await expect(protectedPage.authRequiredMessage).toContainText('This page is only visible to logged-in users.');
    await expect(protectedPage.logoutButton).toBeHidden();
    await expect(protectedPage.cards).toHaveCount(0);
    await expect(page.getByText('PIZZA-VIP-2024')).toHaveCount(0);
    expect(protectedCalls).toEqual([]);

    await expect(protectedPage.loginLink).toHaveAttribute('href', 'login.html');
    await protectedPage.loginLink.click();
    await expect(page).toHaveURL(/\/login\.html$/);
  });

  test('UI-L-10 an invalid token is cleared and the user is sent to the login page', async ({ protectedPage, loginPage, page }) => {
    // Seed a bad token from a page on the same origin, then open the staff area.
    await loginPage.goto();
    await page.evaluate(() => window.localStorage.setItem('auth_token', 'not-a-valid-token'));

    const protectedResponse = page.waitForResponse('**/api/protected');
    await protectedPage.goto();
    expect((await protectedResponse).status()).toBe(401);

    await expect(page).toHaveURL(/\/login\.html$/);
    await expect(loginPage.username).toBeVisible();
    expect(await page.evaluate(() => window.localStorage.getItem('auth_token'))).toBeNull();
  });
});

test(
  'UI-L-12 a logged-out visitor is not told they are logged in',
  {
    tag: ['@regression', '@known-bug'],
    annotation: { type: 'issue', description: 'D3: the welcome text is shown without a token (docs/known-issues.md#d3)' },
  },
  async ({ protectedPage, page }) => {
    test.fail(true, 'D3: the whole main section is shown, including the welcome text');
    await protectedPage.goto();
    await expect(protectedPage.authRequiredMessage).toBeVisible();

    await expect(page.getByText('Welcome! You are logged in.')).toBeHidden();
  },
);
