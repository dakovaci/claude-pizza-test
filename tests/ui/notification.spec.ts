import { test, expect } from '../../fixtures/test';

/** How many pixels of the toast are inside the window, horizontally. */
const visibleWidth = (el: Element) => {
  const r = el.getBoundingClientRect();
  return Math.max(0, Math.min(r.right, window.innerWidth) - Math.max(r.left, 0));
};

test.describe('UI: toast notification', { tag: '@regression' }, () => {
  test('UI-N-01 the toast slides in on screen and hides after 3 seconds', async ({ page, homePage }) => {
    await page.clock.install();
    await homePage.goto();

    await homePage.lookUpOrder('order-001');
    await expect(homePage.notification).toHaveText('Order found');
    await expect(homePage.notification).toHaveClass(/show/);
    await expect(homePage.notification).toBeInViewport({ ratio: 1 });

    // The installed clock still moves with real time, so leave a margin either side of 3 s.
    await page.clock.runFor(2_000);
    await expect(homePage.notification).toHaveClass(/show/);

    await page.clock.runFor(1_200);
    await expect(homePage.notification).not.toHaveClass(/show/);
  });

  test(
    'UI-N-02 no part of the toast stays on screen after it hides',
    {
      tag: '@known-bug',
      annotation: { type: 'issue', description: 'D14: translateX(100%) leaves the 20px right offset on screen (docs/known-issues.md#d14)' },
    },
    async ({ page, homePage }) => {
      test.fail(true, 'D14: a 20px strip of the toast stays visible');
      await page.clock.install();
      await homePage.goto();

      await homePage.lookUpOrder('order-001');
      await expect(homePage.notification).toHaveClass(/show/);
      await page.clock.runFor(3_100);
      await expect(homePage.notification).not.toHaveClass(/show/);

      // Allow the 0.3 s slide-out transition to finish (it runs on real time).
      await expect.poll(() => homePage.notification.evaluate(visibleWidth), { timeout: 2_000 }).toBe(0);
    },
  );
});
