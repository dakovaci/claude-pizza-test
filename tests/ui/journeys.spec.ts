import { test, expect } from '../../fixtures/test';
import { ApiClient } from '../../utils/api-client';
import { CREDENTIALS, Order } from '../../utils/test-data';

/** End-to-end journeys (TEST_PLAN.md §5.12). */
test.describe('E2E journeys', { tag: '@smoke' }, () => {
  test('E2E-01 customer places an order and finds it again after a reload', async ({ homePage, page, api, customerName }) => {
    await homePage.goto();

    await test.step('build the order', async () => {
      await homePage.addToCart({ 'Margherita Pizza': 1, 'Quattro Stagioni': 2, 'Vegetarian Delight': 1 });
      await expect(homePage.cartLines).toHaveCount(3);
      await expect(homePage.totalItems).toHaveText('4');
      await homePage.customerName.fill(customerName);
    });

    const orderId = await test.step('place it', async () => {
      await homePage.placeOrderButton.click();
      await expect(homePage.notification).toContainText('Order placed successfully!');
      await expect(homePage.orderInfo('Customer')).toHaveText(customerName);
      return homePage.orderIdInput.inputValue();
    });

    await test.step('reload and look it up by ID', async () => {
      await page.reload();
      await homePage.menuItems.first().waitFor();
      await expect(homePage.orderDetails).toBeHidden();
      await expect(homePage.emptyCartMessage).toBeVisible();

      await homePage.lookUpOrder(orderId, 'enter');
      await expect(homePage.notification).toHaveText('Order found');
      await expect(homePage.orderInfo('Order ID')).toHaveText(orderId);
      await expect(homePage.orderInfo('Customer')).toHaveText(customerName);
      await expect(homePage.statusBadge).toHaveText('RECEIVED');
      await expect(homePage.orderContentLines()).toHaveText([
        /Margherita Pizza\s*×1/,
        /Quattro Stagioni\s*×2/,
        /Vegetarian Delight\s*×1/,
      ]);
    });

    await test.step('the backend holds the same order', async () => {
      const stored = (await ApiClient.json<Order>(await api.getOrder(orderId))).data!;
      expect(stored).toEqual({
        id: orderId,
        sender: customerName,
        status: 'RECEIVED',
        contents: [
          { name: 'Margherita Pizza', quantity: 1 },
          { name: 'Quattro Stagioni', quantity: 2 },
          { name: 'Vegetarian Delight', quantity: 1 },
        ],
      });
    });
  });

  test('E2E-02 staff delivers a new order', async ({ homePage, api, newOrder }) => {
    const order = await test.step('a customer order arrives', () =>
      newOrder([{ name: 'BBQ Chicken Pizza', quantity: 2 }]),
    );

    await homePage.goto();
    await homePage.lookUpOrder(order.id);
    await expect(homePage.statusBadge).toHaveText('RECEIVED');

    await test.step('send it out for delivery', async () => {
      await homePage.markDeliveringButton.click();
      await expect(homePage.statusBadge).toHaveText('DELIVERING');
    });

    await test.step('mark it delivered', async () => {
      await homePage.markDeliveredButton.click();
      await expect(homePage.statusBadge).toHaveText('DELIVERED');
    });

    await test.step('the backend shows it delivered', async () => {
      const stored = (await ApiClient.json<Order>(await api.getOrder(order.id))).data!;
      expect(stored).toEqual({ ...order, status: 'DELIVERED' });
    });
  });

  test('E2E-03 staff logs in, views protected data and logs out', async ({ homePage, loginPage, protectedPage, page }) => {
    await homePage.goto();

    await test.step('log in from the home page', async () => {
      await homePage.loginLink.click();
      await loginPage.login(CREDENTIALS.valid.username, CREDENTIALS.valid.password, 'enter');
      await expect(page).toHaveURL(/\/protected\.html$/);
    });

    await test.step('view the protected data', async () => {
      await expect(protectedPage.cards).toHaveCount(4);
      await expect(protectedPage.cardValue('VIP Code')).toHaveText('PIZZA-VIP-2024');
    });

    await test.step('log out', async () => {
      await protectedPage.logoutButton.click();
      await expect(page).toHaveURL(/\/login\.html$/);
    });

    await test.step('access is gone', async () => {
      await protectedPage.goto();
      await expect(protectedPage.authRequiredMessage).toBeVisible();
      await expect(protectedPage.cards).toHaveCount(0);
      await expect(page.getByText('PIZZA-VIP-2024')).toHaveCount(0);
    });
  });
});
