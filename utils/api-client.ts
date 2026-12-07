import { APIRequestContext, APIResponse } from '@playwright/test';
import type { Order, OrderItem, OrderStatus } from './test-data';

/** Shape of every JSON response from the Awesome Pizza API. */
export type ApiBody<T = unknown> = {
  success: boolean;
  data?: T;
  message?: string;
  error?: string;
  token?: string;
};

/**
 * Thin wrapper around the Awesome Pizza REST API.
 * Methods return the raw APIResponse so tests can assert on status codes;
 * use `json()` to read the typed body.
 */
export class ApiClient {
  constructor(private readonly request: APIRequestContext) {}

  static async json<T>(response: APIResponse): Promise<ApiBody<T>> {
    return response.json();
  }

  // Menu
  getDailyMenu() {
    return this.request.get('/api/daily-menu');
  }

  // Orders
  getOrder(id: string) {
    return this.request.get(`/api/orders/${encodeURIComponent(id)}`);
  }

  createOrder(body: { sender?: unknown; contents?: unknown } | Record<string, unknown>) {
    return this.request.post('/api/orders', { data: body });
  }

  updateOrder(
    id: string,
    body: { sender?: unknown; status?: OrderStatus | string; contents?: unknown },
  ) {
    return this.request.put(`/api/orders/${encodeURIComponent(id)}`, { data: body });
  }

  /** Creates an order and returns it, failing loudly if the API rejects it. */
  async createOrderOk(sender: string, contents: OrderItem[]): Promise<Order> {
    const response = await this.createOrder({ sender, contents });
    if (response.status() !== 201) {
      throw new Error(`createOrder failed: ${response.status()} ${await response.text()}`);
    }
    return (await ApiClient.json<Order>(response)).data!;
  }

  /** Moves an order to the given status, failing loudly if the API rejects it. */
  async setStatusOk(id: string, status: OrderStatus): Promise<Order> {
    const response = await this.updateOrder(id, { status });
    if (response.status() !== 200) {
      throw new Error(`updateOrder failed: ${response.status()} ${await response.text()}`);
    }
    return (await ApiClient.json<Order>(response)).data!;
  }

  // Auth
  login(username: string, password: string) {
    return this.request.post('/api/login', { data: { username, password } });
  }

  getProtected(token?: string) {
    return this.request.get('/api/protected', { headers: authHeader(token) });
  }

  getAdmin(token?: string) {
    return this.request.get('/api/admin', { headers: authHeader(token) });
  }
}

const authHeader = (token?: string): Record<string, string> =>
  token === undefined ? {} : { Authorization: `Bearer ${token}` };
