import { test, expect } from '../../fixtures/test';
import { CREDENTIALS, VALID_TOKEN } from '../../utils/test-data';

const authToken = (page: import('@playwright/test').Page) =>
  page.evaluate(() => window.localStorage.getItem('auth_token'));

test.describe('UI: login, protected area and logout', () => {
  test('UI-L-01 the Login link on the home page opens the login page', { tag: '@smoke' }, async ({ homePage, loginPage, page }) => {
    await homePage.goto();
    await homePage.loginLink.click();

    await expect(page).toHaveURL(/\/login\.html$/);
    await expect(page).toHaveTitle('Awesome Pizza - Login');
    await expect(loginPage.username).toBeVisible();
    await expect(loginPage.password).toBeVisible();
  });

  test('UI-L-02 valid login opens the staff area with the protected data', { tag: '@smoke' }, async ({ loginPage, protectedPage, page }) => {
    await loginPage.goto();
    await loginPage.login(CREDENTIALS.valid.username, CREDENTIALS.valid.password);

    await expect(page).toHaveURL(/\/protected\.html$/);
    expect(await authToken(page)).toBe(VALID_TOKEN);

    await expect(protectedPage.logoutButton).toBeVisible();
    await expect(protectedPage.cards).toHaveCount(4);
    await expect(protectedPage.secretRecipes).toHaveText([
      'Margherita Supreme',
      'Dragon Pepperoni',
      'Black Truffle Delight',
    ]);
    await expect(protectedPage.cardValue('Staff Discount')).toHaveText('50% off all pizzas');
    await expect(protectedPage.cardValue('VIP Code')).toHaveText('PIZZA-VIP-2024');
    await expect(protectedPage.cardValue('Delivery Note')).toHaveText('Drivers use entrance B');
    await expect(protectedPage.authRequiredMessage).toBeHidden();
  });

  test('UI-L-08 logout clears the token and access to the staff area', { tag: '@smoke' }, async ({ loggedInPage: page, protectedPage }) => {
    await protectedPage.goto();
    await expect(protectedPage.cards).toHaveCount(4);

    await protectedPage.logoutButton.click();

    await expect(page).toHaveURL(/\/login\.html$/);
    expect(await authToken(page)).toBeNull();

    await protectedPage.goto();
    await expect(protectedPage.authRequiredMessage).toBeVisible();
    await expect(protectedPage.logoutButton).toBeHidden();
    await expect(protectedPage.cards).toHaveCount(0);
  });
});

test.describe('UI: login (regression)', { tag: '@regression' }, () => {
  test.beforeEach(async ({ loginPage }) => {
    await loginPage.goto();
  });

  test('UI-L-03 Enter in the password field logs in', async ({ loginPage, protectedPage, page }) => {
    await loginPage.login(CREDENTIALS.valid.username, CREDENTIALS.valid.password, 'enter');

    await expect(page).toHaveURL(/\/protected\.html$/);
    await expect(protectedPage.cards).toHaveCount(4);
  });

  const invalid = [
    { title: 'a wrong password', username: CREDENTIALS.invalid.username, password: CREDENTIALS.invalid.password },
    { title: 'an unknown user', username: 'nobody', password: 'pass' },
    { title: 'a password with a leading space', username: 'user', password: ' pass' },
  ];

  for (const { title, username, password } of invalid) {
    test(`UI-L-04 ${title} shows an error and saves no token`, async ({ loginPage, page }) => {
      await loginPage.login(username, password);

      await expect(loginPage.error).toBeVisible();
      await expect(loginPage.error).toHaveText('Invalid username or password');
      await expect(page).toHaveURL(/\/login\.html$/);
      expect(await authToken(page)).toBeNull();
    });
  }

  test('UI-L-04 the error clears on the next successful attempt', async ({ loginPage, page }) => {
    await loginPage.login('user', 'wrong');
    await expect(loginPage.error).toBeVisible();

    await loginPage.login(CREDENTIALS.valid.username, CREDENTIALS.valid.password);
    await expect(page).toHaveURL(/\/protected\.html$/);
  });

  test('UI-L-06 spaces around the username are ignored', async ({ loginPage, page }) => {
    await loginPage.login('  user ', CREDENTIALS.valid.password);

    await expect(page).toHaveURL(/\/protected\.html$/);
    expect(await authToken(page)).toBe(VALID_TOKEN);
  });

  test('UI-L-11 an unreachable server shows "Login failed — server unreachable"', async ({ loginPage, page }) => {
    await page.route('**/api/login', (route) => route.abort('connectionrefused'));

    await loginPage.login(CREDENTIALS.valid.username, CREDENTIALS.valid.password);

    await expect(loginPage.error).toHaveText('Login failed — server unreachable');
    await expect(page).toHaveURL(/\/login\.html$/);
    expect(await authToken(page)).toBeNull();
  });
});

test('UI-L-07 opening the login page while logged in goes to the staff area', { tag: '@regression' }, async ({ loggedInPage: page, loginPage, protectedPage }) => {
  await loginPage.goto();

  await expect(page).toHaveURL(/\/protected\.html$/);
  await expect(protectedPage.cards).toHaveCount(4);
});
