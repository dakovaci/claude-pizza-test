import { test as base, expect, Page } from '@playwright/test';
import { HomePage } from '../pages/HomePage';
import { LoginPage } from '../pages/LoginPage';
import { ProtectedPage } from '../pages/ProtectedPage';
import { ApiClient } from '../utils/api-client';
import { Order, OrderItem, VALID_TOKEN, uniqueName } from '../utils/test-data';

type Fixtures = {
  /** Page objects. */
  homePage: HomePage;
  loginPage: LoginPage;
  protectedPage: ProtectedPage;

  /** Typed client for the REST API (works in browser and API-only projects). */
  api: ApiClient;

  /** A name unique to this test, for orders it creates. */
  customerName: string;

  /**
   * Factory that creates a fresh order through the API, owned by this test.
   * Use this instead of mutating the seed orders (TEST_PLAN.md §4).
   */
  newOrder: (contents?: OrderItem[], sender?: string) => Promise<Order>;

  /** A page with a valid auth token already in localStorage. */
  loggedInPage: Page;
};

export const test = base.extend<Fixtures>({
  homePage: async ({ page }, use) => {
    await use(new HomePage(page));
  },

  loginPage: async ({ page }, use) => {
    await use(new LoginPage(page));
  },

  protectedPage: async ({ page }, use) => {
    await use(new ProtectedPage(page));
  },

  api: async ({ request }, use) => {
    await use(new ApiClient(request));
  },

  customerName: async ({}, use, testInfo) => {
    await use(uniqueName(testInfo.testId));
  },

  newOrder: async ({ api, customerName }, use) => {
    await use((contents = [{ name: 'Margherita Pizza', quantity: 1 }], sender = customerName) =>
      api.createOrderOk(sender, contents),
    );
  },

  loggedInPage: async ({ page }, use) => {
    // Init scripts run on every navigation. Seed the token only once per tab
    // (tracked in sessionStorage), so that logging out actually sticks.
    await page.addInitScript((token) => {
      if (window.sessionStorage.getItem('__pw_token_seeded')) return;
      window.sessionStorage.setItem('__pw_token_seeded', '1');
      window.localStorage.setItem('auth_token', token);
    }, VALID_TOKEN);
    await use(page);
  },
});

export { expect };
