import AxeBuilder from '@axe-core/playwright';
import type { Locator, Page } from '@playwright/test';
import { test, expect } from '../../fixtures/test';
import { HomePage } from '../../pages/HomePage';
import { LoginPage } from '../../pages/LoginPage';
import { ProtectedPage } from '../../pages/ProtectedPage';
import { ApiClient } from '../../utils/api-client';
import { CREDENTIALS, VALID_TOKEN } from '../../utils/test-data';

type Theme = 'light' | 'dark';

/** A page in a particular state, ready to scan. */
type PageState = {
  name: string;
  open: (page: Page, api: ApiClient) => Promise<void>;
};

const STATES: PageState[] = [
  {
    name: 'home page',
    open: async (page) => {
      await new HomePage(page).goto();
    },
  },
  {
    name: 'home page with a cart, order details and a toast',
    open: async (page, api) => {
      const order = await api.createOrderOk('A11y check', [{ name: 'Margherita Pizza', quantity: 1 }]);
      const home = new HomePage(page);
      await home.goto();
      await home.addToCart({ 'Margherita Pizza': 1, 'Pepperoni Pizza': 2 });
      await home.customerName.fill('A11y check');
      await home.lookUpOrder(order.id);
      await expect(home.markDeliveringButton).toBeVisible();
      await expect(home.notification).toHaveClass(/show/);
    },
  },
  {
    name: 'login page',
    open: async (page) => {
      await new LoginPage(page).goto();
    },
  },
  {
    name: 'login page with an error',
    open: async (page) => {
      const login = new LoginPage(page);
      await login.goto();
      await login.login('user', 'wrong');
      await expect(login.error).toBeVisible();
    },
  },
  {
    name: 'staff page, logged out',
    open: async (page) => {
      const staff = new ProtectedPage(page);
      await staff.goto();
      await expect(staff.authRequiredMessage).toBeVisible();
    },
  },
  {
    name: 'staff page, logged in',
    open: async (page) => {
      await page.evaluate((token) => window.localStorage.setItem('auth_token', token), VALID_TOKEN);
      const staff = new ProtectedPage(page);
      await staff.goto();
      await expect(staff.cards).toHaveCount(4);
    },
  },
];

/** Sets the theme before any page script runs, then opens the state. */
const openInTheme = async (page: Page, api: ApiClient, state: PageState, theme: Theme) => {
  await page.goto('/login.html'); // any same-origin page, to reach localStorage
  await page.evaluate((t) => {
    window.localStorage.clear();
    window.localStorage.setItem('theme', t);
  }, theme);
  await state.open(page, api);
};

/** Serious and critical violations, as `rule: selectors` lines that read well in a failure message. */
const seriousViolations = async (page: Page, options: { only?: string[]; skip?: string[] } = {}) => {
  let builder = new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice']);
  if (options.only) builder = builder.withRules(options.only);
  if (options.skip) builder = builder.disableRules(options.skip);
  const { violations } = await builder.analyze();
  return violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
};

/** Presses Tab until the target has focus, as a keyboard user would. */
const tabTo = async (page: Page, target: Locator, maxPresses = 40) => {
  for (let i = 0; i < maxPresses; i++) {
    if (await target.evaluate((el) => el === document.activeElement).catch(() => false)) return;
    await page.keyboard.press('Tab');
  }
  throw new Error(`Could not reach ${target} with ${maxPresses} Tab presses`);
};

test.describe('A11Y-01 no serious accessibility violations', { tag: ['@a11y', '@regression'] }, () => {
  for (const theme of ['light', 'dark'] as const) {
    for (const state of STATES) {
      test(`${state.name} (${theme})`, async ({ page, api }) => {
        await openInTheme(page, api, state, theme);
        // Colour contrast is a known bug (D11), checked separately below.
        expect(await seriousViolations(page, { skip: ['color-contrast'] })).toEqual([]);
      });
    }
  }
});

test.describe('A11Y-01 colour contrast', { tag: ['@a11y', '@known-bug'] }, () => {
  for (const theme of ['light', 'dark'] as const) {
    test(
      `text meets WCAG AA contrast on every page (${theme})`,
      { annotation: { type: 'issue', description: 'D11: orange text and several buttons and badges fail contrast (docs/known-issues.md#d11)' } },
      async ({ page, api }) => {
        test.fail(true, 'D11: colour contrast fails WCAG AA');
        const failures: string[] = [];
        for (const state of STATES) {
          await openInTheme(page, api, state, theme);
          for (const line of await seriousViolations(page, { only: ['color-contrast'] })) {
            failures.push(`${state.name}: ${line}`);
          }
        }
        expect(failures).toEqual([]);
      },
    );
  }
});

test.describe('A11Y-02 keyboard only', { tag: ['@a11y', '@regression'] }, () => {
  test('a customer can build and place an order with the keyboard', async ({ page, homePage, customerName }) => {
    await homePage.goto();

    await tabTo(page, homePage.menuItem('Margherita Pizza').getByRole('button', { name: '+' }));
    await page.keyboard.press('Enter');
    await expect(homePage.cartLine('Margherita Pizza')).toContainText('Quantity: 1');

    await tabTo(page, homePage.menuItem('Pepperoni Pizza').getByRole('button', { name: '+' }));
    await page.keyboard.press('Space');
    await expect(homePage.cartLine('Pepperoni Pizza')).toContainText('Quantity: 1');

    await tabTo(page, homePage.customerName);
    await page.keyboard.type(customerName);

    await tabTo(page, homePage.placeOrderButton);
    await page.keyboard.press('Enter');

    await expect(homePage.notification).toContainText('Order placed successfully!');
    await expect(homePage.orderInfo('Customer')).toHaveText(customerName);
  });

  test('staff can log in and out with the keyboard', async ({ page, loginPage, protectedPage }) => {
    await loginPage.goto();

    await tabTo(page, loginPage.username);
    await page.keyboard.type(CREDENTIALS.valid.username);
    await page.keyboard.press('Tab');
    await expect(loginPage.password).toBeFocused();
    await page.keyboard.type(CREDENTIALS.valid.password);
    await page.keyboard.press('Enter');

    await expect(page).toHaveURL(/\/protected\.html$/);
    await expect(protectedPage.cards).toHaveCount(4);

    await tabTo(page, protectedPage.logoutButton);
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/login\.html$/);
  });

  test(
    'A11Y-06 focus stays on the quantity button after it is pressed',
    {
      tag: '@known-bug',
      annotation: { type: 'issue', description: 'D12: the menu is re-rendered and focus jumps to the top of the page (docs/known-issues.md#d12)' },
    },
    async ({ page, homePage }) => {
      test.fail(true, 'D12: focus is lost after pressing + or −');
      await homePage.goto();
      const plus = homePage.menuItem('Quattro Stagioni').getByRole('button', { name: '+' });

      await tabTo(page, plus);
      await page.keyboard.press('Enter');
      await expect(homePage.quantityOf('Quattro Stagioni')).toHaveText('1');

      await expect(plus).toBeFocused();
    },
  );
});

test.describe('A11Y-03 form fields and controls are labelled', { tag: ['@a11y', '@regression'] }, () => {
  test('home page', async ({ homePage }) => {
    await homePage.goto();
    await expect(homePage.customerName).toHaveAccessibleName('Your Name:');
    await expect(homePage.orderIdInput).toHaveAccessibleName('Order ID:');
    // UI-T-03
    await expect(homePage.themeToggle).toHaveAttribute('aria-label', 'Toggle dark theme');
    for (const image of await homePage.menuItems.getByRole('img').all()) {
      await expect(image).toHaveAccessibleName(/\S/);
    }
  });

  test('login page', async ({ loginPage }) => {
    await loginPage.goto();
    await expect(loginPage.username).toHaveAccessibleName('Username:');
    await expect(loginPage.password).toHaveAccessibleName('Password:');
    await expect(loginPage.themeToggle).toHaveAccessibleName('Toggle dark theme');
  });
});

test.describe('A11Y-04 / A11Y-05 screen reader support', { tag: ['@a11y', '@known-bug'] }, () => {
  test(
    'A11Y-04 quantity and Remove buttons say which pizza they affect',
    { annotation: { type: 'issue', description: 'D10: buttons are only labelled "−", "+" and "Remove" (docs/known-issues.md#d10)' } },
    async ({ homePage }) => {
      test.fail(true, 'D10: the button names do not include the pizza');
      await homePage.goto();
      await homePage.increase('Margherita Pizza');

      const card = homePage.menuItem('Margherita Pizza');
      await expect(card.getByRole('button').first()).toHaveAccessibleName(/Margherita Pizza/);
      await expect(card.getByRole('button').last()).toHaveAccessibleName(/Margherita Pizza/);
      await expect(homePage.cartLine('Margherita Pizza').getByRole('button')).toHaveAccessibleName(/Margherita Pizza/);
    },
  );

  test(
    'A11Y-05 toasts and the login error are announced',
    { annotation: { type: 'issue', description: 'D10: no live regions for status messages (docs/known-issues.md#d10)' } },
    async ({ homePage, loginPage }) => {
      test.fail(true, 'D10: messages appear without role="alert" or aria-live');
      const isAnnounced = (locator: Locator) =>
        locator.evaluate(
          (el) => ['alert', 'status'].includes(el.getAttribute('role') ?? '') || ['polite', 'assertive'].includes(el.getAttribute('aria-live') ?? ''),
        );

      await homePage.goto();
      expect(await isAnnounced(homePage.notification), 'toast').toBe(true);

      await loginPage.goto();
      expect(await isAnnounced(loginPage.error), 'login error').toBe(true);
    },
  );
});
