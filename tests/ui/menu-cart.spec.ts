import { test, expect } from '../../fixtures/test';
import { ApiClient } from '../../utils/api-client';
import { MENU } from '../../utils/test-data';

type MenuEntry = { name: string; description: string; imageUrl: string };

test.describe('UI: menu and cart', () => {
  test.beforeEach(async ({ homePage }) => {
    await homePage.goto();
  });

  test('UI-C-01 shows the page title and heading', { tag: '@smoke' }, async ({ homePage, page }) => {
    await expect(page).toHaveTitle('Awesome Pizza - Order Online');
    await expect(homePage.heading).toHaveText('🍕 Awesome Pizza');
  });

  test('UI-C-02 shows the menu from the API with descriptions and images', { tag: '@smoke' }, async ({ homePage, api }) => {
    const menu = (await ApiClient.json<MenuEntry[]>(await api.getDailyMenu())).data!;
    expect(menu.map((item) => item.name)).toEqual([...MENU]);

    await expect(homePage.menuItems).toHaveCount(menu.length);
    await expect(homePage.menuItems.getByRole('heading')).toHaveText(menu.map((item) => item.name));

    for (const item of menu) {
      const card = homePage.menuItem(item.name);
      await expect(card.locator('p')).toHaveText(item.description);

      const image = card.getByRole('img', { name: item.name, exact: true });
      await expect(image).toHaveAttribute('src', item.imageUrl);
      // The image really loaded: not broken and not swapped for the fallback placeholder.
      await expect
        .poll(() => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth), {
          message: `${item.name} image loads`,
        })
        .toBeGreaterThan(0);
      await expect(image).toHaveAttribute('src', item.imageUrl);
    }
  });

  test('UI-C-04 + adds pizzas to the cart and updates the totals', { tag: '@smoke' }, async ({ homePage }) => {
    await homePage.increase('Margherita Pizza');
    await expect(homePage.quantityOf('Margherita Pizza')).toHaveText('1');
    await expect(homePage.cartLine('Margherita Pizza')).toContainText('Quantity: 1');
    await expect(homePage.totalItems).toHaveText('1');
    await expect(homePage.emptyCartMessage).toBeHidden();

    await homePage.increase('Margherita Pizza', 2);
    await homePage.increase('BBQ Chicken Pizza');

    await expect(homePage.quantityOf('Margherita Pizza')).toHaveText('3');
    await expect(homePage.quantityOf('BBQ Chicken Pizza')).toHaveText('1');
    await expect(homePage.cartLines).toHaveCount(2);
    await expect(homePage.cartLine('Margherita Pizza')).toContainText('Quantity: 3');
    await expect(homePage.cartLine('BBQ Chicken Pizza')).toContainText('Quantity: 1');
    await expect(homePage.totalItems).toHaveText('4');
  });

  test('UI-C-09 Place Order is enabled only with a name and at least one item', { tag: '@smoke' }, async ({ homePage }) => {
    // Empty cart, blank name.
    await expect(homePage.placeOrderButton).toBeDisabled();

    // Name but no items.
    await homePage.customerName.fill('Jane');
    await expect(homePage.placeOrderButton).toBeDisabled();

    // Items and a name.
    await homePage.increase('Pepperoni Pizza');
    await expect(homePage.placeOrderButton).toBeEnabled();

    // Items but a whitespace-only name counts as blank.
    await homePage.customerName.fill('   ');
    await expect(homePage.placeOrderButton).toBeDisabled();

    // Items but no name.
    await homePage.customerName.fill('');
    await expect(homePage.placeOrderButton).toBeDisabled();

    // Name back, then the last item removed.
    await homePage.customerName.fill('Jane');
    await expect(homePage.placeOrderButton).toBeEnabled();
    await homePage.decrease('Pepperoni Pizza');
    await expect(homePage.placeOrderButton).toBeDisabled();
  });
});

test.describe('UI: menu and cart (regression)', { tag: '@regression' }, () => {
  test.beforeEach(async ({ homePage }) => {
    await homePage.goto();
  });

  test('UI-C-05 − lowers the quantity and removes the line at 0', async ({ homePage }) => {
    await homePage.increase('Quattro Stagioni', 2);
    await homePage.decrease('Quattro Stagioni');
    await expect(homePage.quantityOf('Quattro Stagioni')).toHaveText('1');
    await expect(homePage.cartLine('Quattro Stagioni')).toContainText('Quantity: 1');
    await expect(homePage.totalItems).toHaveText('1');

    await homePage.decrease('Quattro Stagioni');
    await expect(homePage.quantityOf('Quattro Stagioni')).toHaveText('0');
    await expect(homePage.cartLine('Quattro Stagioni')).toHaveCount(0);
    await expect(homePage.emptyCartMessage).toBeVisible();
  });

  test('UI-C-05 − at 0 does nothing', async ({ homePage }) => {
    await homePage.decrease('Pepperoni Pizza', 2);
    await expect(homePage.quantityOf('Pepperoni Pizza')).toHaveText('0');
    await expect(homePage.cartLines).toHaveCount(0);
    await expect(homePage.totalItems).toHaveText('0');

    // A following + still starts from 1, not from a negative count.
    await homePage.increase('Pepperoni Pizza');
    await expect(homePage.quantityOf('Pepperoni Pizza')).toHaveText('1');
  });

  test('UI-C-06 Remove deletes the line and resets the card quantity', async ({ homePage }) => {
    await homePage.increase('Vegetarian Delight', 3);
    await homePage.removeFromCart('Vegetarian Delight');

    await expect(homePage.cartLine('Vegetarian Delight')).toHaveCount(0);
    await expect(homePage.quantityOf('Vegetarian Delight')).toHaveText('0');
    await expect(homePage.emptyCartMessage).toBeVisible();
    await expect(homePage.totalItems).toHaveText('0');
  });

  test('UI-C-07 removing one of several pizzas leaves the others unchanged', async ({ homePage }) => {
    await homePage.addToCart({ 'Margherita Pizza': 2, 'Pepperoni Pizza': 1, 'BBQ Chicken Pizza': 3 });
    await expect(homePage.cartLines.locator('.cart-item-name')).toHaveText([
      'Margherita Pizza',
      'Pepperoni Pizza',
      'BBQ Chicken Pizza',
    ]);
    await expect(homePage.totalItems).toHaveText('6');

    await homePage.removeFromCart('Pepperoni Pizza');

    await expect(homePage.cartLines).toHaveCount(2);
    await expect(homePage.cartLine('Margherita Pizza')).toContainText('Quantity: 2');
    await expect(homePage.cartLine('BBQ Chicken Pizza')).toContainText('Quantity: 3');
    await expect(homePage.quantityOf('Margherita Pizza')).toHaveText('2');
    await expect(homePage.quantityOf('BBQ Chicken Pizza')).toHaveText('3');
    await expect(homePage.totalItems).toHaveText('5');
  });

  test('UI-C-08 an empty cart shows the empty message and a total of 0', async ({ homePage }) => {
    await expect(homePage.emptyCartMessage).toBeVisible();
    await expect(homePage.cartLines).toHaveCount(0);
    await expect(homePage.totalItems).toHaveText('0');
    for (const pizza of MENU) {
      await expect(homePage.quantityOf(pizza)).toHaveText('0');
    }
  });
});

test.describe('UI-C-03 menu failures (mocked)', { tag: '@regression' }, () => {
  test('an empty menu shows an empty grid and no error', async ({ homePage, page }) => {
    await page.route('**/api/daily-menu', (route) =>
      route.fulfill({ json: { success: true, data: [], message: 'Daily menu retrieved successfully' } }),
    );
    const menuResponse = page.waitForResponse('**/api/daily-menu');
    await page.goto('/');
    await menuResponse;

    await expect(homePage.menuItems).toHaveCount(0);
    await expect(homePage.notification).not.toHaveClass(/show/);
  });

  test('an unsuccessful response shows "Failed to load menu"', async ({ homePage, page }) => {
    await page.route('**/api/daily-menu', (route) =>
      route.fulfill({
        status: 500,
        json: { success: false, error: 'Internal server error', message: 'Failed to retrieve daily menu' },
      }),
    );
    await page.goto('/');

    await expect(homePage.notification).toHaveText('Failed to load menu');
    await expect(homePage.notification).toHaveClass(/error/);
    await expect(homePage.menuItems).toHaveCount(0);
  });

  test('a non-JSON error response shows "Error loading menu"', async ({ homePage, page }) => {
    await page.route('**/api/daily-menu', (route) =>
      route.fulfill({ status: 502, contentType: 'text/html', body: '<h1>Bad Gateway</h1>' }),
    );
    await page.goto('/');

    await expect(homePage.notification).toHaveText('Error loading menu');
    await expect(homePage.notification).toHaveClass(/error/);
    await expect(homePage.menuItems).toHaveCount(0);
  });

  test('a network failure shows "Error loading menu"', async ({ homePage, page }) => {
    await page.route('**/api/daily-menu', (route) => route.abort('connectionrefused'));
    await page.goto('/');

    await expect(homePage.notification).toHaveText('Error loading menu');
    await expect(homePage.menuItems).toHaveCount(0);
  });
});
