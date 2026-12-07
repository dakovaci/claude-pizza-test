import { Page, Route } from '@playwright/test';
import { test, expect } from '../../fixtures/test';
import { ApiClient } from '../../utils/api-client';
import { Order, OrderStatus, SEED_ORDERS } from '../../utils/test-data';

test.describe('UI: order management', () => {
  test.beforeEach(async ({ homePage }) => {
    await homePage.goto();
  });

  test('UI-M-01 looks up a sample order with the button', { tag: '@smoke' }, async ({ homePage }) => {
    const seed = SEED_ORDERS['order-001'];

    await homePage.lookUpOrder(seed.id);

    await expect(homePage.notification).toHaveText('Order found');
    await expect(homePage.orderDetails).toBeVisible();
    await expect(homePage.orderInfo('Order ID')).toHaveText(seed.id);
    await expect(homePage.orderInfo('Customer')).toHaveText(seed.sender);
    await expect(homePage.statusBadge).toHaveText(seed.status);
    await expect(homePage.orderContentLines()).toHaveText(
      seed.contents.map(({ name, quantity }) => new RegExp(`${name}\\s*×${quantity}`)),
    );
  });

  const buttonsByStatus: { status: OrderStatus; path: OrderStatus[]; visible: string[] }[] = [
    { status: 'RECEIVED', path: [], visible: ['Mark as Delivering', 'Cancel Order'] },
    { status: 'DELIVERING', path: ['DELIVERING'], visible: ['Mark as Delivered'] },
    { status: 'DELIVERED', path: ['DELIVERING', 'DELIVERED'], visible: [] },
    { status: 'CANCELED', path: ['CANCELED'], visible: [] },
  ];

  for (const { status, path, visible } of buttonsByStatus) {
    test(`UI-M-06 a ${status} order shows the right action buttons`, { tag: '@smoke' }, async ({ homePage, api, newOrder }) => {
      const order = await newOrder();
      for (const step of path) {
        await api.setStatusOk(order.id, step);
      }

      await homePage.lookUpOrder(order.id);
      await expect(homePage.statusBadge).toHaveText(status);
      await expect(homePage.statusBadge).toHaveClass(new RegExp(`status-${status.toLowerCase()}`));

      // Only the expected buttons, in the expected order.
      await expect(homePage.orderDetails.getByRole('button')).toHaveText(visible);
    });
  }

  test('UI-M-07 moves a new order to Delivering and then Delivered', { tag: '@smoke' }, async ({ homePage, newOrder }) => {
    const order = await newOrder();
    await homePage.lookUpOrder(order.id);
    await expect(homePage.statusBadge).toHaveText('RECEIVED');

    await homePage.markDeliveringButton.click();
    await expect(homePage.notification).toHaveText('Order status updated to DELIVERING');
    await expect(homePage.statusBadge).toHaveText('DELIVERING');
    await expect(homePage.statusBadge).toHaveClass(/status-delivering/);
    await expect(homePage.cancelOrderButton).toBeHidden();

    await homePage.markDeliveredButton.click();
    await expect(homePage.notification).toHaveText('Order status updated to DELIVERED');
    await expect(homePage.statusBadge).toHaveText('DELIVERED');
    await expect(homePage.statusBadge).toHaveClass(/status-delivered/);
    await expect(homePage.orderDetails.getByRole('button')).toHaveCount(0);
  });
});

test.describe('UI: order management (regression)', { tag: '@regression' }, () => {
  test.beforeEach(async ({ homePage }) => {
    await homePage.goto();
  });

  test('UI-M-02 Enter in the Order ID field looks up the order', async ({ homePage }) => {
    const seed = SEED_ORDERS['order-002'];
    await homePage.lookUpOrder(seed.id, 'enter');

    await expect(homePage.notification).toHaveText('Order found');
    await expect(homePage.orderInfo('Order ID')).toHaveText(seed.id);
    await expect(homePage.orderInfo('Customer')).toHaveText(seed.sender);
    await expect(homePage.statusBadge).toHaveText(seed.status);
  });

  test('UI-M-03 an empty ID shows a message and sends no request', async ({ homePage, page }) => {
    const lookups: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes('/api/orders/')) lookups.push(request.url());
    });

    for (const value of ['', '   ']) {
      await homePage.lookUpOrder(value);
      await expect(homePage.notification).toHaveText('Please enter an order ID');
      await expect(homePage.notification).toHaveClass(/error/);
    }

    await expect(homePage.orderDetails).toBeHidden();
    expect(lookups).toEqual([]);
  });

  test('UI-M-04 an unknown ID shows "Order not found" and hides the details', async ({ homePage }) => {
    // Show an order first, to check the panel is hidden again.
    await homePage.lookUpOrder('order-001');
    await expect(homePage.orderDetails).toBeVisible();

    const id = 'order-does-not-exist';
    await homePage.lookUpOrder(id);

    await expect(homePage.notification).toHaveText(`Order not found: Order with ID '${id}' not found`);
    await expect(homePage.notification).toHaveClass(/error/);
    await expect(homePage.orderDetails).toBeHidden();
  });

  test('UI-M-05 spaces around the ID are ignored', async ({ homePage, page }) => {
    const request = page.waitForRequest('**/api/orders/order-003');
    await homePage.lookUpOrder('  order-003  ');
    await request;

    await expect(homePage.notification).toHaveText('Order found');
    await expect(homePage.orderInfo('Order ID')).toHaveText('order-003');
  });

  test('UI-M-08 Cancel Order sets the status to CANCELED', async ({ homePage, api, newOrder }) => {
    const order = await newOrder();
    await homePage.lookUpOrder(order.id);

    await homePage.cancelOrderButton.click();

    await expect(homePage.notification).toHaveText('Order status updated to CANCELED');
    await expect(homePage.statusBadge).toHaveText('CANCELED');
    await expect(homePage.statusBadge).toHaveClass(/status-canceled/);
    await expect(homePage.orderDetails.getByRole('button')).toHaveCount(0);

    const stored = (await ApiClient.json<Order>(await api.getOrder(order.id))).data!;
    expect(stored.status).toBe('CANCELED');
  });
});

test.describe('UI-M-09 status update failures (mocked)', { tag: '@regression' }, () => {
  test.beforeEach(async ({ homePage }) => {
    await homePage.goto();
  });

  /** Mocks PUT /api/orders/:id only; lookups still reach the real server. */
  const mockPut = (page: Page, handler: (route: Route) => Promise<void>) =>
    page.route('**/api/orders/*', (route) =>
      route.request().method() === 'PUT' ? handler(route) : route.fallback(),
    );

  test('an error response shows the server message and keeps the status', async ({ homePage, page, api, newOrder }) => {
    const order = await newOrder();
    await mockPut(page, (route) =>
      route.fulfill({
        status: 500,
        json: { success: false, error: 'Internal server error', message: 'Failed to update order' },
      }),
    );
    await homePage.lookUpOrder(order.id);

    await homePage.markDeliveringButton.click();

    await expect(homePage.notification).toHaveText('Failed to update order: Failed to update order');
    await expect(homePage.notification).toHaveClass(/error/);
    await expect(homePage.statusBadge).toHaveText('RECEIVED');
    await expect(homePage.markDeliveringButton).toBeVisible();
    await expect(homePage.cancelOrderButton).toBeVisible();

    const stored = (await ApiClient.json<Order>(await api.getOrder(order.id))).data!;
    expect(stored.status).toBe('RECEIVED');
  });

  test('a network failure shows "Error updating order status" and keeps the status', async ({ homePage, page, newOrder }) => {
    const order = await newOrder();
    await mockPut(page, (route) => route.abort('connectionrefused'));
    await homePage.lookUpOrder(order.id);

    await homePage.cancelOrderButton.click();

    await expect(homePage.notification).toHaveText('Error updating order status');
    await expect(homePage.statusBadge).toHaveText('RECEIVED');
    await expect(homePage.cancelOrderButton).toBeVisible();
  });
});
