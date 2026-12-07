import { Page, Route } from '@playwright/test';
import { test, expect } from '../../fixtures/test';
import { HomePage } from '../../pages/HomePage';
import { ApiClient } from '../../utils/api-client';
import { ORDER_ID_PATTERN, Order } from '../../utils/test-data';

const ITEMS = { 'Margherita Pizza': 2, 'Pepperoni Pizza': 1 };

test.describe('UI: placing an order', () => {
  test.beforeEach(async ({ homePage }) => {
    await homePage.goto();
  });

  test('UI-P-01 places an order and shows its details', { tag: '@smoke' }, async ({ homePage, customerName }) => {
    await homePage.placeOrder(customerName, ITEMS);

    // Toast with the new ID.
    await expect(homePage.notification).toHaveText(/^Order placed successfully! Order ID: order-\d+-\d+$/);
    const orderId = (await homePage.notification.textContent())!.split('Order ID: ')[1];
    expect(orderId).toMatch(ORDER_ID_PATTERN);

    // Form reset.
    await expect(homePage.emptyCartMessage).toBeVisible();
    await expect(homePage.totalItems).toHaveText('0');
    await expect(homePage.customerName).toHaveValue('');
    await expect(homePage.placeOrderButton).toBeDisabled();
    for (const pizza of Object.keys(ITEMS)) {
      await expect(homePage.quantityOf(pizza)).toHaveText('0');
    }

    // Order details shown for the new order.
    await expect(homePage.orderIdInput).toHaveValue(orderId);
    await expect(homePage.orderDetails).toBeVisible();
    await expect(homePage.orderInfo('Order ID')).toHaveText(orderId);
    await expect(homePage.orderInfo('Customer')).toHaveText(customerName);
    await expect(homePage.statusBadge).toHaveText('RECEIVED');
    await expect(homePage.orderContentLines()).toHaveText([/Margherita Pizza\s*×2/, /Pepperoni Pizza\s*×1/]);
  });

  test('UI-P-02 sends the cart contents to POST /api/orders', { tag: '@smoke' }, async ({ homePage, page, customerName }) => {
    const requestPromise = page.waitForRequest(
      (request) => request.url().endsWith('/api/orders') && request.method() === 'POST',
    );

    await homePage.placeOrder(customerName, ITEMS);

    const request = await requestPromise;
    expect(request.headers()['content-type']).toContain('application/json');
    expect(request.postDataJSON()).toEqual({
      sender: customerName,
      contents: [
        { name: 'Margherita Pizza', quantity: 2 },
        { name: 'Pepperoni Pizza', quantity: 1 },
      ],
    });

    const response = await request.response();
    expect(response!.status()).toBe(201);
  });
});

test.describe('UI: placing an order (regression)', { tag: '@regression' }, () => {
  test.beforeEach(async ({ homePage }) => {
    await homePage.goto();
  });

  test('UI-P-03 the order shown in the UI is the one stored on the server', async ({ homePage, api, customerName }) => {
    await homePage.placeOrder(customerName, { 'Quattro Stagioni': 1, 'BBQ Chicken Pizza': 2 });
    await expect(homePage.notification).toContainText('Order placed successfully!');

    const orderId = await homePage.orderIdInput.inputValue();
    const stored = (await ApiClient.json<Order>(await api.getOrder(orderId))).data!;

    await expect(homePage.orderInfo('Order ID')).toHaveText(stored.id);
    await expect(homePage.orderInfo('Customer')).toHaveText(stored.sender);
    await expect(homePage.statusBadge).toHaveText(stored.status);
    await expect(homePage.orderContentLines()).toHaveText(
      stored.contents.map(({ name, quantity }) => new RegExp(`${name}\\s*×${quantity}`)),
    );
    expect(stored).toMatchObject({
      sender: customerName,
      status: 'RECEIVED',
      contents: [
        { name: 'Quattro Stagioni', quantity: 1 },
        { name: 'BBQ Chicken Pizza', quantity: 2 },
      ],
    });
  });
});

test.describe('UI: placing an order fails (mocked)', { tag: '@regression' }, () => {
  test.beforeEach(async ({ homePage }) => {
    await homePage.goto();
  });

  /** Mocks POST /api/orders only; other requests reach the real server. */
  const mockPost = (page: Page, handler: (route: Route) => Promise<void>) =>
    page.route('**/api/orders', (route) =>
      route.request().method() === 'POST' ? handler(route) : route.fallback(),
    );

  /** The cart and name are kept, so the customer can try again. */
  const expectFormKept = async (homePage: HomePage, name: string) => {
    await expect(homePage.customerName).toHaveValue(name);
    await expect(homePage.cartLine('Margherita Pizza')).toContainText('Quantity: 2');
    await expect(homePage.totalItems).toHaveText('2');
    await expect(homePage.placeOrderButton).toBeEnabled();
    await expect(homePage.orderDetails).toBeHidden();
  };

  test('UI-P-04 a 400 response shows the server message and keeps the cart', async ({ homePage, page, customerName }) => {
    const message = 'Each order item must have a valid name';
    await mockPost(page, (route) =>
      route.fulfill({ status: 400, json: { success: false, error: 'Bad request', message } }),
    );

    await homePage.placeOrder(customerName, { 'Margherita Pizza': 2 });

    await expect(homePage.notification).toHaveText(`Failed to place order: ${message}`);
    await expect(homePage.notification).toHaveClass(/error/);
    await expectFormKept(homePage, customerName);
  });

  test('UI-P-05 a network failure shows "Error placing order" and keeps the cart', async ({ homePage, page, customerName }) => {
    await mockPost(page, (route) => route.abort('connectionrefused'));

    await homePage.placeOrder(customerName, { 'Margherita Pizza': 2 });

    await expect(homePage.notification).toHaveText('Error placing order');
    await expect(homePage.notification).toHaveClass(/error/);
    await expectFormKept(homePage, customerName);
  });
});
