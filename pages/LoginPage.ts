import { Locator, Page } from '@playwright/test';
import { BasePage } from './BasePage';

/** `/login.html`: staff login. */
export class LoginPage extends BasePage {
  readonly path = '/login.html';

  readonly username: Locator;
  readonly password: Locator;
  readonly loginButton: Locator;
  readonly error: Locator;
  readonly hint: Locator;

  constructor(page: Page) {
    super(page);
    this.username = page.getByLabel('Username:');
    this.password = page.getByLabel('Password:');
    this.loginButton = page.getByRole('button', { name: 'Login' });
    this.error = page.locator('#login-error');
    this.hint = page.locator('.login-hint');
  }

  async login(username: string, password: string, via: 'button' | 'enter' = 'button') {
    await this.username.fill(username);
    await this.password.fill(password);
    if (via === 'enter') {
      await this.password.press('Enter');
    } else {
      await this.loginButton.click();
    }
  }
}
