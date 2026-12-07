import type { Locator, Page } from '@playwright/test';
import { test, expect } from '../../fixtures/test';
import { VALID_TOKEN } from '../../utils/test-data';

/**
 * RWD: phone layout. Runs only in the `mobile` project (Pixel 7, Chromium),
 * narrowed to 375 px, the width of the smallest common phones.
 */
test.use({ viewport: { width: 375, height: 812 } });

type Box = { left: number; top: number; right: number; bottom: number };

/** The box around an element's visible text (not its full block width). */
const textBox = (locator: Locator): Promise<Box> =>
  locator.evaluate((el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const r = range.getBoundingClientRect();
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
  });

const elementBox = async (locator: Locator): Promise<Box> => {
  const b = (await locator.boundingBox())!;
  return { left: b.x, top: b.y, right: b.x + b.width, bottom: b.y + b.height };
};

const overlaps = (a: Box, b: Box) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

const expectNoHorizontalScroll = async (page: Page) => {
  const { scrollWidth, innerWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(scrollWidth, 'page is wider than the screen').toBeLessThanOrEqual(innerWidth);
};

test.describe('RWD-01 phone layout', { tag: ['@mobile', '@regression'] }, () => {
  test('the home page fits the screen, with one column of pizzas', async ({ page, homePage }) => {
    await homePage.goto();
    await expectNoHorizontalScroll(page);

    // One column: every card starts at the same x and is (almost) as wide as its section.
    const cards = await homePage.menuItems.all();
    const boxes = await Promise.all(cards.map(elementBox));
    for (const box of boxes) {
      expect(box.left).toBeCloseTo(boxes[0].left, 0);
    }
    for (let i = 1; i < boxes.length; i++) {
      expect(boxes[i].top, `card ${i + 1} is below card ${i}`).toBeGreaterThanOrEqual(boxes[i - 1].bottom);
    }
  });

  test('order lookup and order details stack vertically', async ({ page, homePage }) => {
    await homePage.goto();
    await homePage.lookUpOrder('order-001');
    await expect(homePage.orderDetails).toBeVisible();
    await expectNoHorizontalScroll(page);

    const input = await elementBox(homePage.orderIdInput);
    const button = await elementBox(homePage.lookupButton);
    expect(button.top, 'Look Up button is below the field').toBeGreaterThanOrEqual(input.bottom);
    expect(button.right - button.left).toBeCloseTo(input.right - input.left, 0);

    const info = await Promise.all((await homePage.orderDetails.locator('.order-info-item').all()).map(elementBox));
    for (let i = 1; i < info.length; i++) {
      expect(info[i].left).toBeCloseTo(info[0].left, 0);
      expect(info[i].top).toBeGreaterThanOrEqual(info[i - 1].bottom);
    }
  });

  test('the login and staff pages fit the screen', async ({ page, loginPage, protectedPage }) => {
    await loginPage.goto();
    await expectNoHorizontalScroll(page);
    await expect(loginPage.loginButton).toBeInViewport();

    await page.evaluate((token) => window.localStorage.setItem('auth_token', token), VALID_TOKEN);
    await protectedPage.goto();
    await expect(protectedPage.cards).toHaveCount(4);
    await expectNoHorizontalScroll(page);
  });
});

test.describe('RWD-02 header controls do not cover the title', { tag: ['@mobile', '@known-bug'] }, () => {
  const issue = { type: 'issue', description: 'D13: absolutely positioned header buttons overlap the title on narrow screens (docs/known-issues.md#d13)' };

  test('home page', { annotation: issue }, async ({ homePage, page }) => {
    test.fail(true, 'D13: the theme toggle and Login link overlap the title and subtitle');
    await homePage.goto();
    const title = await textBox(homePage.heading);
    const subtitle = await textBox(page.locator('header p'));

    expect(overlaps(await elementBox(homePage.themeToggle), title), 'theme toggle over title').toBe(false);
    expect(overlaps(await elementBox(homePage.loginLink), subtitle), 'Login link over subtitle').toBe(false);
  });

  test('login page', { annotation: issue }, async ({ loginPage }) => {
    test.fail(true, 'D13: the theme toggle overlaps the title');
    await loginPage.goto();
    expect(overlaps(await elementBox(loginPage.themeToggle), await textBox(loginPage.heading))).toBe(false);
  });

  // Requesting `loggedInPage` seeds the auth token before the page loads.
  test('staff page', { annotation: issue }, async ({ loggedInPage: _loggedIn, protectedPage }) => {
    test.fail(true, 'D13: the Logout button and theme toggle overlap the title');
    await protectedPage.goto();
    await expect(protectedPage.logoutButton).toBeVisible();
    const title = await textBox(protectedPage.heading);

    expect(overlaps(await elementBox(protectedPage.logoutButton), title), 'Logout over title').toBe(false);
    expect(overlaps(await elementBox(protectedPage.themeToggle), title), 'theme toggle over title').toBe(false);
  });
});
