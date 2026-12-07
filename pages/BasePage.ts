import { Locator, Page } from '@playwright/test';

/** Elements shared by every page of the app: header and theme toggle. */
export abstract class BasePage {
  readonly heading: Locator;
  readonly themeToggle: Locator;

  constructor(readonly page: Page) {
    this.heading = page.getByRole('heading', { level: 1 });
    this.themeToggle = page.getByRole('button', { name: 'Toggle dark theme' });
  }

  abstract readonly path: string;

  async goto() {
    await this.page.goto(this.path);
  }

  /** Returns 'dark' or null (light), as set on <html data-theme>. */
  currentTheme() {
    return this.page.locator('html').getAttribute('data-theme');
  }
}
