import { test, expect } from '../../fixtures/test';
import { ApiClient } from '../../utils/api-client';
import { MENU } from '../../utils/test-data';

type MenuEntry = { name: string; description: string; imageUrl: string };

test.describe('API: daily menu', () => {
  test('API-M-01 returns the 5 menu items', { tag: '@smoke' }, async ({ api }) => {
    const response = await api.getDailyMenu();
    expect(response.status()).toBe(200);

    const body = await ApiClient.json<MenuEntry[]>(response);
    expect(body.success).toBe(true);
    expect(body.message).toBe('Daily menu retrieved successfully');
    expect(body.data).toHaveLength(5);
    expect(body.data!.map((item) => item.name)).toEqual([...MENU]);
  });

  test('API-M-02 every item has a non-empty name, description and imageUrl', { tag: '@regression' }, async ({ api }) => {
    const body = await ApiClient.json<MenuEntry[]>(await api.getDailyMenu());

    for (const item of body.data!) {
      expect(Object.keys(item).sort()).toEqual(['description', 'imageUrl', 'name']);
      for (const field of ['name', 'description', 'imageUrl'] as const) {
        expect(typeof item[field], `${item.name}.${field}`).toBe('string');
        expect(item[field].trim(), `${item.name}.${field}`).not.toBe('');
      }
    }
  });

  test('API-M-03 every imageUrl serves a PNG', { tag: '@regression' }, async ({ api, request }) => {
    const body = await ApiClient.json<MenuEntry[]>(await api.getDailyMenu());

    for (const item of body.data!) {
      const image = await request.get(`/${item.imageUrl.replace(/^\//, '')}`);
      expect(image.status(), item.imageUrl).toBe(200);
      expect(image.headers()['content-type'], item.imageUrl).toContain('image/png');
    }
  });

  test('API-M-04 sends CORS headers and answers preflight requests', { tag: '@regression' }, async ({ api, request }) => {
    const response = await api.getDailyMenu();
    expect(response.headers()['access-control-allow-origin']).toBe('*');

    const preflight = await request.fetch('/api/daily-menu', { method: 'OPTIONS' });
    expect(preflight.status()).toBe(200);
    expect(preflight.headers()['access-control-allow-methods']).toContain('GET');
  });
});
