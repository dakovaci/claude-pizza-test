import { test, expect } from '../../fixtures/test';
import { HomePage } from '../../pages/HomePage';

/**
 * SEC-01 / SEC-02: stored XSS through order data (D1, docs/known-issues.md#d1).
 *
 * The page builds the order details with innerHTML, so HTML in a customer or
 * item name is rendered and its event handlers run. Each payload sets a
 * window flag if it executes.
 */
const payload = (flag: string) => `<img src=x onerror="window.${flag}=1">`;

/** Waits until any <img> injected into the order details has loaded or failed, so onerror has had its chance to run. */
const settleImages = (homePage: HomePage) =>
  homePage.page.waitForFunction(() =>
    Array.from(document.querySelectorAll('#order-details img')).every((img) => (img as HTMLImageElement).complete),
  );

const flagValue = (homePage: HomePage, flag: string) =>
  homePage.page.evaluate((name) => (window as unknown as Record<string, unknown>)[name], flag);

test.describe('Security: XSS through order data', { tag: ['@security', '@known-bug'] }, () => {
  test(
    'SEC-01 a customer name is shown as text, not run as HTML',
    { annotation: { type: 'issue', description: 'D1: order details are rendered with innerHTML (docs/known-issues.md#d1)' } },
    async ({ homePage }) => {
      test.fail(true, 'D1: the customer name is inserted as HTML');
      const name = payload('__xssSender');

      await homePage.goto();
      await homePage.placeOrder(name, { 'Margherita Pizza': 1 });
      await expect(homePage.notification).toContainText('Order placed successfully!');
      await settleImages(homePage);

      expect(await flagValue(homePage, '__xssSender'), 'injected script ran').toBeUndefined();
      await expect(homePage.orderDetails.locator('img'), 'injected element rendered').toHaveCount(0);
      await expect(homePage.orderInfo('Customer')).toHaveText(name);
    },
  );

  test(
    'SEC-01 a customer name stored through the API is safe when staff look the order up',
    { annotation: { type: 'issue', description: 'D1: order details are rendered with innerHTML (docs/known-issues.md#d1)' } },
    async ({ homePage, newOrder }) => {
      test.fail(true, 'D1: the customer name is inserted as HTML');
      const name = payload('__xssStoredSender');
      const order = await newOrder(undefined, name);

      await homePage.goto();
      await homePage.lookUpOrder(order.id);
      await expect(homePage.notification).toHaveText('Order found');
      await settleImages(homePage);

      expect(await flagValue(homePage, '__xssStoredSender'), 'injected script ran').toBeUndefined();
      await expect(homePage.orderInfo('Customer')).toHaveText(name);
    },
  );

  test(
    'SEC-02 an item name stored through the API is shown as text, not run as HTML',
    { annotation: { type: 'issue', description: 'D1: order details are rendered with innerHTML (docs/known-issues.md#d1)' } },
    async ({ homePage, newOrder }) => {
      test.fail(true, 'D1: item names are inserted as HTML');
      const itemName = payload('__xssItem');
      const order = await newOrder([{ name: itemName, quantity: 1 }]);

      await homePage.goto();
      await homePage.lookUpOrder(order.id);
      await expect(homePage.notification).toHaveText('Order found');
      await settleImages(homePage);

      expect(await flagValue(homePage, '__xssItem'), 'injected script ran').toBeUndefined();
      await expect(homePage.orderContentLines().first()).toContainText(itemName);
    },
  );
});
