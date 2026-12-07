import { test, expect } from '../../fixtures/test';
import { CREDENTIALS, VALID_TOKEN, makeToken } from '../../utils/test-data';

test.describe('API: login', () => {
  test('API-A-01 valid credentials return a token', { tag: '@smoke' }, async ({ api }) => {
    const { username, password } = CREDENTIALS.valid;
    const response = await api.login(username, password);
    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual({ success: true, token: VALID_TOKEN });
  });

  const invalid: { title: string; data: Record<string, unknown> }[] = [
    { title: 'wrong password', data: CREDENTIALS.invalid },
    { title: 'unknown user', data: { username: 'nobody', password: 'pass' } },
    { title: 'username in a different case', data: { username: 'User', password: 'pass' } },
    { title: 'empty body', data: {} },
    { title: 'empty strings', data: { username: '', password: '' } },
  ];

  for (const { title, data } of invalid) {
    test(`API-A-02 rejects ${title}`, { tag: '@regression' }, async ({ request }) => {
      const response = await request.post('/api/login', { data });
      expect(response.status()).toBe(401);
      expect(await response.json()).toEqual({ success: false, error: 'Invalid credentials' });
    });
  }
});

test.describe('API: protected endpoint', () => {
  test('API-A-03 a valid token returns the staff data', { tag: '@smoke' }, async ({ api }) => {
    const response = await api.getProtected(VALID_TOKEN);
    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual({
      success: true,
      message: 'Access granted',
      data: {
        secretRecipes: ['Margherita Supreme', 'Dragon Pepperoni', 'Black Truffle Delight'],
        staffDiscount: '50% off all pizzas',
        vipCode: 'PIZZA-VIP-2024',
        deliveryNote: 'Drivers use entrance B',
      },
    });
  });

  const unauthorised: { title: string; headers: Record<string, string> }[] = [
    { title: 'no Authorization header', headers: {} },
    { title: 'a non-Bearer scheme', headers: { Authorization: `Basic ${VALID_TOKEN}` } },
    { title: 'an empty Bearer token', headers: { Authorization: 'Bearer ' } },
    { title: 'a wrong token', headers: { Authorization: 'Bearer not-the-token' } },
    { title: 'a forged admin token', headers: { Authorization: `Bearer ${makeToken({ role: 'admin', x: 1 })}` } },
  ];

  for (const { title, headers } of unauthorised) {
    test(`API-A-04 rejects ${title}`, { tag: '@regression' }, async ({ request }) => {
      const response = await request.get('/api/protected', { headers });
      expect(response.status()).toBe(401);
      expect(await response.json()).toEqual({
        success: false,
        error: 'Unauthorized',
        message: 'Valid token required',
      });
    });
  }
});

test.describe('API-A-05 admin endpoint', { tag: '@regression' }, () => {
  test('accepts the valid token', async ({ api }) => {
    const response = await api.getAdmin(VALID_TOKEN);
    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual({ success: true, message: 'Welcome, admin!' });
  });

  test('returns 401 without a token', async ({ api }) => {
    const response = await api.getAdmin();
    expect(response.status()).toBe(401);
    expect(await response.json()).toEqual({ success: false, error: 'Unauthorized', message: 'Token required' });
  });

  test('returns 401 for a token that is not base64 JSON', async ({ api }) => {
    const response = await api.getAdmin('not-a-json-token');
    expect(response.status()).toBe(401);
    expect(await response.json()).toEqual({ success: false, error: 'Unauthorized', message: 'Invalid token format' });
  });

  test('returns 403 for a non-admin role', async ({ api }) => {
    const response = await api.getAdmin(makeToken({ role: 'user' }));
    expect(response.status()).toBe(403);
    expect(await response.json()).toEqual({ success: false, error: 'Forbidden', message: 'Not authorised' });
  });
});

test(
  'API-A-06 rejects a forged admin token',
  {
    tag: ['@security', '@known-bug'],
    annotation: { type: 'issue', description: 'D2: /api/admin trusts any base64 token with role "admin" (docs/known-issues.md#d2)' },
  },
  async ({ api }) => {
    test.fail(true, 'D2: the token signature is not checked');
    const response = await api.getAdmin(makeToken({ role: 'admin', x: 1 }));
    expect([401, 403]).toContain(response.status());
  },
);
