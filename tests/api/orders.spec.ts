import { test, expect } from '../../fixtures/test';
import { ApiClient } from '../../utils/api-client';
import { Order, ORDER_ID_PATTERN, ORDER_STATUSES, SEED_ORDERS } from '../../utils/test-data';

const VALID_CONTENTS = [{ name: 'Margherita Pizza', quantity: 1 }];

const MSG = {
  senderRequired: 'Order sender is required and must be a non-empty string',
  contentsRequired: 'Order contents are required and must be a non-empty array',
  itemName: 'Each order item must have a valid name',
  itemQuantity: 'Each order item must have a valid quantity (positive number)',
  senderUpdate: 'Order sender must be a non-empty string',
  contentsUpdate: 'Order contents must be a non-empty array',
  invalidStatus: `Status must be one of: ${ORDER_STATUSES.join(', ')}`,
};

test.describe('API: create and read orders', () => {
  test('API-O-01 POST creates an order with status RECEIVED', { tag: '@smoke' }, async ({ api, customerName }) => {
    const contents = [
      { name: 'Margherita Pizza', quantity: 2 },
      { name: 'Pepperoni Pizza', quantity: 1 },
    ];
    const response = await api.createOrder({ sender: customerName, contents });
    expect(response.status()).toBe(201);

    const body = await ApiClient.json<Order>(response);
    expect(body.success).toBe(true);
    expect(body.message).toBe('Order created successfully');
    expect(body.data!.id).toMatch(ORDER_ID_PATTERN);
    expect(body.data).toEqual({ id: body.data!.id, sender: customerName, status: 'RECEIVED', contents });
  });

  test('API-O-02 GET returns the created order', { tag: '@smoke' }, async ({ api, newOrder }) => {
    const created = await newOrder();

    const response = await api.getOrder(created.id);
    expect(response.status()).toBe(200);

    const body = await ApiClient.json<Order>(response);
    expect(body.success).toBe(true);
    expect(body.message).toBe('Order retrieved successfully');
    expect(body.data).toEqual(created);
  });

  for (const seed of Object.values(SEED_ORDERS)) {
    test(`API-O-03 GET returns sample order ${seed.id}`, { tag: '@regression' }, async ({ api }) => {
      const response = await api.getOrder(seed.id);
      expect(response.status()).toBe(200);
      expect((await ApiClient.json<Order>(response)).data).toEqual(seed);
    });
  }

  test('API-O-04 GET an unknown ID returns 404', { tag: '@regression' }, async ({ api }) => {
    const id = 'order-does-not-exist';
    const response = await api.getOrder(id);
    expect(response.status()).toBe(404);
    expect(await response.json()).toEqual({
      success: false,
      error: 'Not found',
      message: `Order with ID '${id}' not found`,
    });
  });

  test('API-O-05 POST trims the sender', { tag: '@regression' }, async ({ api, customerName }) => {
    const created = await api.createOrderOk(`   ${customerName}  `, VALID_CONTENTS);
    expect(created.sender).toBe(customerName);
  });

  test('API-O-13 two orders created in a row get different IDs', { tag: '@regression' }, async ({ newOrder }) => {
    const [first, second] = await Promise.all([newOrder(), newOrder()]);
    expect(first.id).not.toBe(second.id);
  });
});

test.describe('API-O-06 POST validation', { tag: '@regression' }, () => {
  const cases: { title: string; body: Record<string, unknown>; message: string }[] = [
    { title: 'missing sender', body: { contents: VALID_CONTENTS }, message: MSG.senderRequired },
    { title: 'empty sender', body: { sender: '', contents: VALID_CONTENTS }, message: MSG.senderRequired },
    { title: 'whitespace-only sender', body: { sender: '   ', contents: VALID_CONTENTS }, message: MSG.senderRequired },
    { title: 'non-string sender', body: { sender: 123, contents: VALID_CONTENTS }, message: MSG.senderRequired },
    { title: 'missing contents', body: { sender: 'PW' }, message: MSG.contentsRequired },
    { title: 'empty contents', body: { sender: 'PW', contents: [] }, message: MSG.contentsRequired },
    { title: 'string contents', body: { sender: 'PW', contents: 'Margherita Pizza' }, message: MSG.contentsRequired },
    { title: 'object contents', body: { sender: 'PW', contents: { name: 'Margherita Pizza', quantity: 1 } }, message: MSG.contentsRequired },
    { title: 'item without name', body: { sender: 'PW', contents: [{ quantity: 1 }] }, message: MSG.itemName },
    { title: 'item with empty name', body: { sender: 'PW', contents: [{ name: '', quantity: 1 }] }, message: MSG.itemName },
    { title: 'item with whitespace name', body: { sender: 'PW', contents: [{ name: '  ', quantity: 1 }] }, message: MSG.itemName },
    { title: 'item without quantity', body: { sender: 'PW', contents: [{ name: 'Margherita Pizza' }] }, message: MSG.itemQuantity },
    { title: 'item with quantity 0', body: { sender: 'PW', contents: [{ name: 'Margherita Pizza', quantity: 0 }] }, message: MSG.itemQuantity },
    { title: 'item with negative quantity', body: { sender: 'PW', contents: [{ name: 'Margherita Pizza', quantity: -1 }] }, message: MSG.itemQuantity },
    { title: 'item with string quantity', body: { sender: 'PW', contents: [{ name: 'Margherita Pizza', quantity: '2' }] }, message: MSG.itemQuantity },
    { title: 'second item invalid', body: { sender: 'PW', contents: [...VALID_CONTENTS, { name: 'Pepperoni Pizza', quantity: 0 }] }, message: MSG.itemQuantity },
    // README documents `name`, but the API needs `sender` (D7).
    { title: 'README-style `name` instead of `sender`', body: { name: 'PW', contents: VALID_CONTENTS }, message: MSG.senderRequired },
  ];

  for (const { title, body, message } of cases) {
    test(`rejects ${title}`, async ({ api }) => {
      const response = await api.createOrder(body);
      expect(response.status()).toBe(400);
      expect(await response.json()).toEqual({ success: false, error: 'Bad request', message });
    });
  }
});

test.describe('API: update orders', () => {
  test('API-O-07 status moves RECEIVED → DELIVERING → DELIVERED', { tag: '@smoke' }, async ({ api, newOrder }) => {
    const order = await newOrder();

    for (const status of ['DELIVERING', 'DELIVERED'] as const) {
      const response = await api.updateOrder(order.id, { status });
      expect(response.status()).toBe(200);
      const body = await ApiClient.json<Order>(response);
      expect(body.message).toBe('Order updated successfully');
      expect(body.data).toEqual({ ...order, status });
    }

    expect((await ApiClient.json<Order>(await api.getOrder(order.id))).data!.status).toBe('DELIVERED');
  });

  test('API-O-08 a RECEIVED order can be canceled', { tag: '@regression' }, async ({ api, newOrder }) => {
    const order = await newOrder();
    const response = await api.updateOrder(order.id, { status: 'CANCELED' });
    expect(response.status()).toBe(200);
    expect((await ApiClient.json<Order>(response)).data!.status).toBe('CANCELED');
  });

  for (const status of ['COOKING', 'received', '']) {
    test(`API-O-09 rejects invalid status "${status}"`, { tag: '@regression' }, async ({ api, newOrder }) => {
      const order = await newOrder();
      const response = await api.updateOrder(order.id, { status });
      expect(response.status()).toBe(400);
      expect(await response.json()).toEqual({ success: false, error: 'Bad request', message: MSG.invalidStatus });

      // The order is unchanged.
      expect((await ApiClient.json<Order>(await api.getOrder(order.id))).data).toEqual(order);
    });
  }

  test('API-O-10 PUT updates sender and contents and keeps other fields', { tag: '@regression' }, async ({ api, newOrder, customerName }) => {
    const order = await newOrder();
    const contents = [{ name: 'Quattro Stagioni', quantity: 3 }];

    const response = await api.updateOrder(order.id, { sender: `  ${customerName} v2 `, contents });
    expect(response.status()).toBe(200);
    expect((await ApiClient.json<Order>(response)).data).toEqual({
      id: order.id,
      status: 'RECEIVED',
      sender: `${customerName} v2`,
      contents,
    });
  });

  test.describe('API-O-10 PUT validation', { tag: '@regression' }, () => {
    const cases: { title: string; body: Record<string, unknown>; message: string }[] = [
      { title: 'empty sender', body: { sender: '' }, message: MSG.senderUpdate },
      { title: 'whitespace-only sender', body: { sender: '  ' }, message: MSG.senderUpdate },
      { title: 'non-string sender', body: { sender: 42 }, message: MSG.senderUpdate },
      { title: 'empty contents', body: { contents: [] }, message: MSG.contentsUpdate },
      { title: 'non-array contents', body: { contents: 'Margherita Pizza' }, message: MSG.contentsUpdate },
      { title: 'item with empty name', body: { contents: [{ name: '', quantity: 1 }] }, message: MSG.itemName },
      { title: 'item with quantity 0', body: { contents: [{ name: 'Margherita Pizza', quantity: 0 }] }, message: MSG.itemQuantity },
    ];

    for (const { title, body, message } of cases) {
      test(`rejects ${title}`, async ({ api, newOrder }) => {
        const order = await newOrder();
        const response = await api.updateOrder(order.id, body);
        expect(response.status()).toBe(400);
        expect(await response.json()).toEqual({ success: false, error: 'Bad request', message });
        expect((await ApiClient.json<Order>(await api.getOrder(order.id))).data).toEqual(order);
      });
    }
  });

  test('API-O-11 PUT on an unknown ID returns 404', { tag: '@regression' }, async ({ api }) => {
    const id = 'order-does-not-exist';
    const response = await api.updateOrder(id, { status: 'DELIVERING' });
    expect(response.status()).toBe(404);
    expect(await response.json()).toEqual({
      success: false,
      error: 'Not found',
      message: `Order with ID '${id}' not found`,
    });
  });

  test('API-O-12 PUT with an empty body leaves the order unchanged', { tag: '@regression' }, async ({ api, newOrder }) => {
    const order = await newOrder();
    const response = await api.updateOrder(order.id, {});
    expect(response.status()).toBe(200);
    expect((await ApiClient.json<Order>(response)).data).toEqual(order);
  });
});

test.describe('API: known bugs', { tag: '@known-bug' }, () => {
  test(
    'API-O-14 a DELIVERED order cannot go back to RECEIVED',
    { annotation: { type: 'issue', description: 'D5: no status transition rules on the server (docs/known-issues.md#d5)' } },
    async ({ api, newOrder }) => {
      test.fail(true, 'D5: the server accepts any status transition');
      const order = await newOrder();
      await api.setStatusOk(order.id, 'DELIVERING');
      await api.setStatusOk(order.id, 'DELIVERED');

      const response = await api.updateOrder(order.id, { status: 'RECEIVED' });
      expect(response.status()).toBe(400);
    },
  );

  test(
    'API-O-15 rejects an item that is not on the menu',
    { annotation: { type: 'issue', description: 'D6: items are not checked against the menu (docs/known-issues.md#d6)' } },
    async ({ api, customerName }) => {
      test.fail(true, 'D6: items are not checked against the menu');
      const response = await api.createOrder({ sender: customerName, contents: [{ name: 'Sushi', quantity: 1 }] });
      expect(response.status()).toBe(400);
    },
  );

  test(
    'API-O-15 rejects a fractional quantity',
    { annotation: { type: 'issue', description: 'D6: fractional quantities are accepted (docs/known-issues.md#d6)' } },
    async ({ api, customerName }) => {
      test.fail(true, 'D6: fractional quantities are accepted');
      const response = await api.createOrder({
        sender: customerName,
        contents: [{ name: 'Margherita Pizza', quantity: 1.5 }],
      });
      expect(response.status()).toBe(400);
    },
  );

  test(
    'API-O-15 rejects an unreasonably large quantity',
    { annotation: { type: 'issue', description: 'D6: quantity has no upper limit (docs/known-issues.md#d6)' } },
    async ({ api, customerName }) => {
      test.fail(true, 'D6: any positive quantity is accepted');
      const response = await api.createOrder({
        sender: customerName,
        contents: [{ name: 'Margherita Pizza', quantity: 1_000_000 }],
      });
      expect(response.status()).toBe(400);
    },
  );

  test(
    'API-O-16 malformed JSON returns a JSON error body',
    { annotation: { type: 'issue', description: 'D8: Express returns an HTML error page (docs/known-issues.md#d8)' } },
    async ({ request }) => {
      test.fail(true, 'D8: malformed JSON returns an HTML error page');
      const response = await request.post('/api/orders', {
        headers: { 'Content-Type': 'application/json' },
        data: '{"sender": "PW",',
      });
      expect(response.status()).toBe(400);
      expect(response.headers()['content-type']).toContain('application/json');
      expect(await response.json()).toMatchObject({ success: false });
    },
  );

  test(
    'API-O-16 unknown API routes return a JSON 404',
    { annotation: { type: 'issue', description: 'D8: Express returns an HTML error page (docs/known-issues.md#d8)' } },
    async ({ request }) => {
      test.fail(true, 'D8: unknown routes return an HTML error page');
      const response = await request.get('/api/does-not-exist');
      expect(response.status()).toBe(404);
      expect(response.headers()['content-type']).toContain('application/json');
      expect(await response.json()).toMatchObject({ success: false });
    },
  );
});
