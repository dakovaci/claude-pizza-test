import { Locator, Page } from '@playwright/test';
import { BasePage } from './BasePage';

export type ProtectedCard = 'Secret Recipes' | 'Staff Discount' | 'VIP Code' | 'Delivery Note';

/** `/protected.html`: staff area. */
export class ProtectedPage extends BasePage {
  readonly path = '/protected.html';

  readonly logoutButton: Locator;
  readonly mainContent: Locator;
  readonly authRequiredMessage: Locator;
  readonly loginLink: Locator;
  readonly dataContainer: Locator;
  readonly cards: Locator;
  readonly secretRecipes: Locator;

  constructor(page: Page) {
    super(page);
    this.logoutButton = page.getByRole('button', { name: /logout/i });
    this.mainContent = page.locator('#main-content');
    this.authRequiredMessage = page.locator('#auth-required-msg');
    this.loginLink = this.authRequiredMessage.getByRole('link', { name: 'Log in' });
    this.dataContainer = page.locator('#protected-data');
    this.cards = this.dataContainer.locator('.protected-card');
    this.secretRecipes = this.card('Secret Recipes').locator('li');
  }

  card(label: ProtectedCard): Locator {
    return this.cards.filter({
      has: this.page.locator('.protected-label', { hasText: label }),
    });
  }

  /** Single-value cards (all except Secret Recipes). */
  cardValue(label: Exclude<ProtectedCard, 'Secret Recipes'>): Locator {
    return this.card(label).locator('.protected-value');
  }
}
