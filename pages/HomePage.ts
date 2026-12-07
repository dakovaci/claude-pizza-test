import { Locator, Page } from '@playwright/test';
import { BasePage } from './BasePage';

/** `/`: menu, cart, place order, order management. */
export class HomePage extends BasePage {
  readonly path = '/';

  // Header
  readonly loginLink: Locator;

  // Menu
  readonly menuItems: Locator;

  // Order form / cart
  readonly customerName: Locator;
  readonly cartItems: Locator;
  readonly cartLines: Locator;
  readonly emptyCartMessage: Locator;
  readonly totalItems: Locator;
  readonly placeOrderButton: Locator;

  // Order management
  readonly orderIdInput: Locator;
  readonly lookupButton: Locator;
  readonly orderDetails: Locator;
  readonly statusBadge: Locator;
  readonly markDeliveringButton: Locator;
  readonly markDeliveredButton: Locator;
  readonly cancelOrderButton: Locator;

  // Toast
  readonly notification: Locator;

  constructor(page: Page) {
    super(page);
    this.loginLink = page.getByRole('link', { name: /login/i });

    this.menuItems = page.locator('#menu-container .menu-item');

    this.customerName = page.getByLabel('Your Name:');
    this.cartItems = page.locator('#cart-items');
    this.cartLines = this.cartItems.locator('.cart-item');
    this.emptyCartMessage = this.cartItems.getByText('Your cart is empty');
    this.totalItems = page.locator('#total-items');
    this.placeOrderButton = page.getByRole('button', { name: 'Place Order' });

    this.orderIdInput = page.getByLabel('Order ID:');
    this.lookupButton = page.getByRole('button', { name: 'Look Up Order' });
    this.orderDetails = page.locator('#order-details');
    this.statusBadge = this.orderDetails.locator('.status-badge');
    this.markDeliveringButton = this.orderDetails.getByRole('button', { name: 'Mark as Delivering' });
    this.markDeliveredButton = this.orderDetails.getByRole('button', { name: 'Mark as Delivered' });
    this.cancelOrderButton = this.orderDetails.getByRole('button', { name: 'Cancel Order' });

    this.notification = page.locator('#notification');
  }

  /** Navigates to the home page and waits for the menu to render. */
  async goto() {
    await super.goto();
    await this.menuItems.first().waitFor();
  }

  // ---- Menu ----

  /** The menu card for a pizza, matched by its exact heading. */
  menuItem(pizza: string): Locator {
    return this.menuItems.filter({
      has: this.page.getByRole('heading', { name: pizza, exact: true }),
    });
  }

  quantityOf(pizza: string): Locator {
    return this.menuItem(pizza).locator('.quantity-display');
  }

  async increase(pizza: string, times = 1) {
    for (let i = 0; i < times; i++) {
      await this.menuItem(pizza).getByRole('button', { name: '+' }).click();
    }
  }

  async decrease(pizza: string, times = 1) {
    for (let i = 0; i < times; i++) {
      await this.menuItem(pizza).getByRole('button', { name: '−' }).click();
    }
  }

  // ---- Cart ----

  cartLine(pizza: string): Locator {
    return this.cartLines.filter({
      has: this.page.locator('.cart-item-name', { hasText: pizza }),
    });
  }

  async removeFromCart(pizza: string) {
    await this.cartLine(pizza).getByRole('button', { name: 'Remove' }).click();
  }

  /** Adds pizzas to the cart, e.g. addToCart({ 'Margherita Pizza': 2 }). */
  async addToCart(items: Record<string, number>) {
    for (const [pizza, quantity] of Object.entries(items)) {
      await this.increase(pizza, quantity);
    }
  }

  /** Fills the name, adds the items, and clicks Place Order. */
  async placeOrder(name: string, items: Record<string, number>) {
    await this.addToCart(items);
    await this.customerName.fill(name);
    await this.placeOrderButton.click();
  }

  // ---- Order management ----

  async lookUpOrder(id: string, via: 'button' | 'enter' = 'button') {
    await this.orderIdInput.fill(id);
    if (via === 'enter') {
      await this.orderIdInput.press('Enter');
    } else {
      await this.lookupButton.click();
    }
  }

  /** Value cell for an order-info field: 'Order ID', 'Customer' or 'Status'. */
  orderInfo(label: 'Order ID' | 'Customer' | 'Status'): Locator {
    return this.orderDetails
      .locator('.order-info-item')
      .filter({ has: this.page.locator('.order-info-label', { hasText: label }) })
      .locator('.order-info-value');
  }

  orderContentLines(): Locator {
    return this.orderDetails.locator('.content-item');
  }
}
