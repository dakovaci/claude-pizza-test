/** Static reference data for the Awesome Pizza app under test. */

export const MENU = [
  'Margherita Pizza',
  'Pepperoni Pizza',
  'Quattro Stagioni',
  'Vegetarian Delight',
  'BBQ Chicken Pizza',
] as const;

export type PizzaName = (typeof MENU)[number];

export const ORDER_STATUSES = ['RECEIVED', 'DELIVERING', 'DELIVERED', 'CANCELED'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export type OrderItem = { name: string; quantity: number };

export type Order = {
  id: string;
  sender: string;
  status: OrderStatus;
  contents: OrderItem[];
};

/** Orders seeded by the server. Read-only: never mutate these in tests (TEST_PLAN.md §4). */
export const SEED_ORDERS: Record<string, Order> = {
  'order-001': {
    id: 'order-001',
    sender: 'John Doe',
    status: 'RECEIVED',
    contents: [
      { name: 'Margherita Pizza', quantity: 2 },
      { name: 'Pepperoni Pizza', quantity: 1 },
    ],
  },
  'order-002': {
    id: 'order-002',
    sender: 'Jane Smith',
    status: 'DELIVERING',
    contents: [
      { name: 'Vegetarian Delight', quantity: 1 },
      { name: 'BBQ Chicken Pizza', quantity: 1 },
    ],
  },
  'order-003': {
    id: 'order-003',
    sender: 'Mike Johnson',
    status: 'DELIVERED',
    contents: [{ name: 'Quattro Stagioni', quantity: 3 }],
  },
};

export const ORDER_ID_PATTERN = /^order-\d+-\d+$/;

export const CREDENTIALS = {
  valid: { username: 'user', password: 'pass' },
  invalid: { username: 'user', password: 'wrong' },
} as const;

/** The server's hard-coded token: base64('{"role":"admin"}'). */
export const VALID_TOKEN = 'eyJyb2xlIjoiYWRtaW4ifQ==';

/** Builds a base64 bearer token from an arbitrary payload (for auth tests). */
export const makeToken = (payload: unknown): string =>
  Buffer.from(JSON.stringify(payload)).toString('base64');

/** A customer name that is unique per test, so parallel tests never collide. */
export const uniqueName = (testId: string, prefix = 'PW'): string =>
  `${prefix} ${testId.slice(0, 8)} ${Date.now().toString(36)}`;
