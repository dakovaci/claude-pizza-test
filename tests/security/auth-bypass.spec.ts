import { test, expect } from '../../fixtures/test';
import { makeToken } from '../../utils/test-data';

const SECRETS = [
  'Margherita Supreme',
  'Dragon Pepperoni',
  'Black Truffle Delight',
  '50% off all pizzas',
  'PIZZA-VIP-2024',
  'Drivers use entrance B',
];

test.describe('Security: authentication', { tag: '@security' }, () => {
  test(
    'SEC-03 the admin endpoint rejects a forged token',
    {
      tag: '@known-bug',
      annotation: { type: 'issue', description: 'D2: /api/admin trusts any base64 token with role "admin" (docs/known-issues.md#d2)' },
    },
    async ({ api }) => {
      test.fail(true, 'D2: the token signature is not checked');

      // Two forgeries that differ from the real token but claim the admin role.
      for (const payload of [{ role: 'admin', x: 1 }, { role: 'admin', user: 'attacker' }]) {
        const response = await api.getAdmin(makeToken(payload));
        expect([401, 403], JSON.stringify(payload)).toContain(response.status());
      }
    },
  );

  test('SEC-04 the staff data is only served by the authorised API', async ({ request }) => {
    // Static files anyone can download must not contain the secrets.
    for (const path of ['/protected.html', '/protected.js', '/login.html', '/login.js', '/', '/script.js']) {
      const response = await request.get(path);
      expect(response.status(), path).toBe(200);
      const body = await response.text();
      for (const secret of SECRETS) {
        expect(body, `${path} contains "${secret}"`).not.toContain(secret);
      }
    }

    // And the API refuses to give them out without the token.
    const anonymous = await request.get('/api/protected');
    expect(anonymous.status()).toBe(401);
    const anonymousBody = await anonymous.text();
    for (const secret of SECRETS) {
      expect(anonymousBody).not.toContain(secret);
    }
  });
});
