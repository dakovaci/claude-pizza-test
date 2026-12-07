# Awesome Pizza: Test Plan

Target: `http://localhost:3000/`, from the app in `../awesome-pizza`, started with `npm start`
Framework: Playwright Test (TypeScript)
Status: **In progress.** Steps 1–7 of §7 are done: API (`tests/api`, 67 tests); UI, security and accessibility tests on 3 desktop browsers; phone-layout tests (`mobile` project); and visual tests (`visual` project, macOS baselines only so far). 320 test runs in total. CI runs on GitHub Actions (§6). Remaining: Linux visual baselines and the P3 UI cases UI-C-10, UI-P-06, UI-P-07 and UI-L-05.

---

## 1. What the application does

I explored the running site in a browser and read the source code in `awesome-pizza/api`, `ui` and `model`.

### 1.1 Pages

| Page | URL | Features |
|---|---|---|
| **Home / Order** | `/` | Today's menu (5 pizzas with an image, name and description). There are `−` / `+` quantity buttons on each card. A "Your Order" form has a customer name field, a cart with a **Remove** button per line and a **Total Items** count. **Place Order** is disabled until the cart has at least one item and the name is filled in. **Order Management** looks up an order by ID (button or Enter key) and shows its ID, customer, status badge and items. Status buttons depend on the status: RECEIVED shows **Mark as Delivering** and **Cancel Order**; DELIVERING shows **Mark as Delivered**. A toast notification appears for 3 s. There is a dark/light theme toggle and a 🔒 Login link. |
| **Login** | `/login.html` | Username and password fields. Submit with the button or by pressing Enter in the password field. Shows "Invalid username or password" on failure. The token is stored in `localStorage.auth_token`. A user who is already logged in is redirected to `/protected.html`. The page shows the demo credentials as a hint: `user` / `pass`. |
| **Protected (staff area)** | `/protected.html` | With a token, it shows 4 cards: Secret Recipes, Staff Discount, VIP Code and Delivery Note, plus a **Logout** button. Without a token, it shows a "Log in to continue" message. An invalid token (401) is cleared and the user is redirected to the login page. |

### 1.2 API

| Method | Endpoint | Notes |
|---|---|---|
| GET | `/api/daily-menu` | Returns 5 menu entries: `{name, description, imageUrl}` |
| GET | `/api/orders/:id` | Returns 200 with the order, or 404 |
| POST | `/api/orders` | Body: `{sender, contents:[{name, quantity}]}`. Returns 201 with `status: RECEIVED` and a generated ID `order-<ts>-<rand>`, or 400 if validation fails |
| PUT | `/api/orders/:id` | Updates `sender`, `status` and/or `contents`, all optional. Returns 200, 400 or 404 |
| POST | `/api/login` | `user`/`pass` returns 200 and a token; anything else returns 401 |
| GET | `/api/protected` | Needs `Authorization: Bearer <token>` with the exact hard-coded token. Returns 200 or 401 |
| GET | `/api/admin` | Base64-decodes the bearer token and returns 200 if `role === "admin"`. Returns 401 with no token or an invalid one, and 403 for a role that isn't admin |

### 1.3 Data and state

- **All data is in memory and shared.** Orders persist until the server restarts.
- Sample orders: `order-001` (RECEIVED), `order-002` (DELIVERING), `order-003` (DELIVERED).
- Theme preference is stored in `localStorage.theme`. The auth token is stored in `localStorage.auth_token`.

---

## 2. Problems found while exploring

I checked each of these against the running app. Issue drafts with steps to reproduce and suggested fixes are in [`docs/known-issues.md`](docs/known-issues.md). The tests that cover them should be marked with `test.fail()` and a comment linking to the issue, so they become a known-bug list. Once the bug is fixed, the test is expected to pass and Playwright will report it, which tells us to remove the marker.

| # | Severity | Finding | Evidence |
|---|---|---|---|
| D1 | **High (security)** | **Stored XSS.** The customer name, item names and menu fields are inserted with `innerHTML` without escaping. | I entered the name `<img src=x onerror=…>` and the script ran when the order details were displayed. |
| D2 | **High (security)** | **`/api/admin` accepts a forged token.** Any base64 JSON containing `role: "admin"` is accepted, because the signature isn't checked. | A token made from `{"role":"admin","x":1}` returned 200 "Welcome, admin!" |
| D3 | Medium | **The protected page says you're logged in when you aren't.** Without a token, it still shows "🔑 Protected Area – Welcome! You are logged in…" next to the "Log in to continue" message. | Checked in the browser |
| D4 | Low | **The theme toggle doesn't work on `/protected.html` when you're logged out,** because its listener is only attached after the token check. | Clicking the toggle did nothing |
| D5 | Medium | **No order status rules on the server.** For example, `DELIVERED → RECEIVED` is accepted. Only the UI limits the transitions. | PUT on `order-003` returned 200 |
| D6 | Medium | **Order items aren't checked against the menu, and quantities can be fractions.** For example, `{"name":"Sushi","quantity":1.5}` is accepted. There's no upper limit on quantity either. | POST returned 201 |
| D7 | Low (docs) | **The README says the order body uses `name`, but the API needs `sender`.** A body with `name` is rejected with 400. | Checked |
| D8 | Low | **Unknown `/api/*` routes and malformed JSON return Express's HTML error page** instead of the documented JSON error format. | `GET /api/nope` returned an HTML 404 |
| D9 | Low | **No reset or delete endpoint.** Tests can't clean up the orders they create, which affects how tests stay independent of each other (see §4). | Code review |
| D10 | Info | **Login and protected-page errors are only marked up for sight.** The `#login-error` element has no `role="alert"`, and the cart has no live region for screen readers. | Code review |
| D11 | Medium (a11y) | **Colour contrast fails WCAG AA** on the orange headings, buttons, badges and toast, in both themes. | axe scan (step 6) |
| D12 | Medium (a11y) | **Keyboard focus is lost after pressing + or −,** because the whole menu is re-rendered. | Keyboard test (step 6) |
| D13 | Low | **Header buttons overlap the title on phones** (375 px). | Mobile layout test (step 6) |
| D14 | Low | **A 20px strip of the toast stays visible** after it hides. | Toast test (step 6) |

---

## 3. Test architecture

### 3.1 Playwright projects

| Project | What it runs | Browsers |
|---|---|---|
| `api` | `tests/api/**`, using the `request` fixture with no browser | n/a |
| `chromium`, `firefox`, `webkit` | `tests/ui/**`, `tests/security/**`, `tests/a11y/**` | Desktop |
| `mobile` | `tests/ui/**` tagged `@mobile` | Pixel 7 |
| `visual` | `tests/visual/**` | Desktop Chrome |

### 3.2 Config changes (done)

- `baseURL: 'http://localhost:3000'`
- `webServer: { command: 'npm start', cwd: '../awesome-pizza', url: 'http://localhost:3000', reuseExistingServer: !process.env.CI }`
  - **CI:** the workflow checks out this repo and `awesome-pizza` side by side, so the default `../awesome-pizza` path works there too (see §6).
- Keep `trace: 'on-first-retry'`. Add `screenshot: 'only-on-failure'`.
- `fullyParallel` is safe only if tests follow the data rules in §4.

### 3.3 Proposed folder structure

```
tests/
  api/        menu.spec.ts, orders.spec.ts, auth.spec.ts
  ui/         menu-cart.spec.ts, place-order.spec.ts, order-management.spec.ts,
              login.spec.ts, protected.spec.ts, theme.spec.ts,
              journeys.spec.ts (E2E, §5.12), notification.spec.ts,
              responsive.spec.ts (@mobile)
  security/   xss.spec.ts, auth-bypass.spec.ts
  a11y/       axe.spec.ts           (@axe-core/playwright)
  visual/     screenshots.spec.ts   (optional, chromium only)
pages/        BasePage.ts, HomePage.ts, LoginPage.ts, ProtectedPage.ts   (Page Objects)
fixtures/     test.ts: extends `test` with page objects, an `api` client,
              a unique `customerName`, a `newOrder` fixture (creates an order
              through the API) and a `loggedInPage` fixture (puts the token in
              localStorage)
utils/        api-client.ts, test-data.ts (menu list, credentials, statuses)
docs/         known-issues.md (issue drafts for D1–D10)
```

### 3.4 Conventions

- Locators: prefer `getByRole`, `getByLabel` and `getByText`. Use the IDs (`#customer-name`, `#place-order-btn`) only where there's no accessible name. The quantity buttons have no accessible names (just `−` and `+`), so scope them to their menu card: `card.getByRole('button', { name: '+' })`.
- The toast disappears after 3 s, so assert on it immediately with `expect(...).toHaveText()`. Never use fixed waits.
- Tags: `@smoke`, `@regression`, `@security`, `@a11y`, `@mobile` and `@known-bug`.

---

## 4. Test data and isolation

The backend is shared and in memory, and has no reset endpoint (D9). So:

1. **Never change the sample orders** (`order-001/002/003`). Read-only lookups are allowed. Any test that changes status must **create its own order** through the API in a fixture.
2. Use a unique customer name in every test, such as `` `PW ${testInfo.testId}` ``, so that the tests can run in parallel safely.
3. Run the UI tests that use auth with **a separate localStorage per test.** Playwright already gives each test a fresh context. For the logged-in state, set `auth_token` directly instead of going through the login form, except in the login tests themselves.
4. A `storageState` setup project is **not** needed, because the token is fixed and can be set directly.
5. Locally, use `reuseExistingServer`. In CI, start a fresh server for each job so the data starts clean.

---

## 5. Test cases

Priority: **P1** = smoke or critical path, **P2** = core regression, **P3** = edge case or nice to have.

### 5.1 API: Menu (`tests/api/menu.spec.ts`)

| ID | Pri | Case |
|---|---|---|
| API-M-01 | P1 | GET `/api/daily-menu` returns 200 and `success: true`, with exactly 5 items |
| API-M-02 | P2 | Every item has a non-empty `name`, `description` and `imageUrl` (schema check) |
| API-M-03 | P2 | Every `imageUrl` returns 200 with an `image/png` content type |
| API-M-04 | P3 | The CORS header `Access-Control-Allow-Origin: *` is present, and `OPTIONS` returns 200 |

### 5.2 API: Orders (`tests/api/orders.spec.ts`)

| ID | Pri | Case |
|---|---|---|
| API-O-01 | P1 | POST with a valid body returns 201, `status: RECEIVED`, an ID matching `/^order-\d+-\d+$/`, and the request's contents |
| API-O-02 | P1 | GET the new order by ID returns 200 with the same data |
| API-O-03 | P2 | GET `order-001`, `order-002` and `order-003` returns the expected sample data (read only) |
| API-O-04 | P2 | GET an unknown ID returns 404 with the message `Order with ID '<id>' not found` |
| API-O-05 | P2 | The sender is trimmed: `"  Bob  "` is stored as `"Bob"` |
| API-O-06 | P2 | POST validation returns **400** with the right message (data-driven): missing, empty or whitespace-only `sender`, or a non-string `sender`; missing, empty or non-array `contents`; an item with a missing or empty `name`; an item with `quantity` that is missing, 0, negative or a string |
| API-O-07 | P1 | PUT `status` follows the transitions RECEIVED → DELIVERING → DELIVERED, and returns 200 at each step |
| API-O-08 | P2 | PUT RECEIVED → CANCELED returns 200 |
| API-O-09 | P2 | PUT with an invalid status (`"COOKING"` or lowercase `"received"`) returns 400 with the list of valid statuses |
| API-O-10 | P2 | PUT `sender` and `contents` updates them and leaves other fields as they were. Applies the same validation as API-O-06 |
| API-O-11 | P2 | PUT on an unknown ID returns 404 |
| API-O-12 | P3 | PUT with an empty body `{}` returns 200 and leaves the order unchanged |
| API-O-13 | P3 | Two POSTs in quick succession get different IDs |
| API-O-14 | P3 `@known-bug` | Illegal transition DELIVERED → RECEIVED should be rejected (D5) |
| API-O-15 | P3 `@known-bug` | An item that isn't on the menu or a fractional quantity should be rejected (D6) |
| API-O-16 | P3 `@known-bug` | Malformed JSON and unknown `/api/*` routes should return a JSON error body (D8) |

### 5.3 API: Auth (`tests/api/auth.spec.ts`)

| ID | Pri | Case |
|---|---|---|
| API-A-01 | P1 | POST `/api/login` with `user`/`pass` returns 200 with a `token` |
| API-A-02 | P2 | Wrong password, unknown user, empty body or a username with a different case (`User`) returns 401 `Invalid credentials` |
| API-A-03 | P1 | GET `/api/protected` with a valid token returns 200 with the 4 data fields |
| API-A-04 | P2 | `/api/protected` with no header, a non-Bearer scheme, `Bearer ` with nothing after it, or a wrong token returns 401 |
| API-A-05 | P2 | `/api/admin` with the valid token returns 200. No token returns 401. A token that isn't base64 JSON returns 401 `Invalid token format`. `{"role":"user"}` returns 403 |
| API-A-06 | P2 `@security @known-bug` | A forged token `{"role":"admin","x":1}` should be **rejected** (D2) |

### 5.4 UI: Menu and cart (`tests/ui/menu-cart.spec.ts`)

| ID | Pri | Case |
|---|---|---|
| UI-C-01 | P1 | The page title is "Awesome Pizza - Order Online" and the heading is "🍕 Awesome Pizza" |
| UI-C-02 | P1 | 5 menu cards are shown with the names from the API, in the API's order. Each card has a description and its image loads (`naturalWidth > 0`) and has alt text equal to the pizza's name |
| UI-C-03 | P2 | Mock `/api/daily-menu` with `page.route` to return an empty list, an error, or a 500: an empty grid or the "Failed to load menu" / "Error loading menu" toast appears |
| UI-C-04 | P1 | `+` increases the card's quantity. The cart shows the line "Quantity: N", and **Total Items** shows the total across pizzas |
| UI-C-05 | P2 | `−` decreases the quantity. Going down to 0 removes the line. Pressing `−` at 0 has no effect: the quantity stays at 0 and no line appears |
| UI-C-06 | P2 | **Remove** on a cart line removes it and resets that card's quantity to 0 |
| UI-C-07 | P2 | With several pizzas in the cart, the lines and totals are correct, and removing one leaves the others unchanged |
| UI-C-08 | P2 | An empty cart shows "Your cart is empty" and `Total Items: 0` |
| UI-C-09 | P1 | **Place Order** is disabled when the cart is empty and the name is blank, when there are items but no name, and when there is a name but no items. It is enabled when both are present. A name of only spaces counts as blank |
| UI-C-10 | P3 | The cart is **not** saved across a reload. The cart resets, which is the intended behaviour |

### 5.5 UI: Placing an order (`tests/ui/place-order.spec.ts`)

| ID | Pri | Case |
|---|---|---|
| UI-P-01 | P1 | Happy path: add 2 Margherita and 1 Pepperoni, enter a name, and click Place Order. Then: the toast shows "Order placed successfully! Order ID: order-…"; the cart and name are cleared; the button is disabled again; the Order ID field holds the new ID; the order details show the correct customer, RECEIVED and the items |
| UI-P-02 | P1 | The request body sent to `POST /api/orders` matches the cart (`sender` and `contents`). Check it with `page.waitForRequest` |
| UI-P-03 | P2 | The created order exists on the backend: a GET through the API matches the UI |
| UI-P-04 | P2 | Mock a 400 response for the POST: the toast shows "Failed to place order: <message>" and the cart is kept |
| UI-P-05 | P3 | Mock a network failure (`route.abort()`): the toast shows "Error placing order" |
| UI-P-06 | P3 | A name with leading and trailing spaces is trimmed in the order details |
| UI-P-07 | P3 | Unicode and long names (such as `Zoë Ñúñez 🍕` or 200 characters) display correctly |

### 5.6 UI: Order management (`tests/ui/order-management.spec.ts`)

| ID | Pri | Case |
|---|---|---|
| UI-M-01 | P1 | Look up `order-001` with the button: the details show John Doe, RECEIVED and 2 lines, and the "Order found" toast appears |
| UI-M-02 | P2 | Look up an order by pressing **Enter** in the ID field |
| UI-M-03 | P2 | An empty ID shows the "Please enter an order ID" toast and makes no request |
| UI-M-04 | P2 | An unknown ID shows the "Order not found: …" toast and hides the details panel |
| UI-M-05 | P2 | The ID is trimmed before lookup |
| UI-M-06 | P1 | The buttons match the status: RECEIVED shows Delivering and Cancel, DELIVERING shows Delivered, and DELIVERED and CANCELED show no buttons. Check this with orders created in a fixture |
| UI-M-07 | P1 | Full flow on a new order: Mark as Delivering, then Mark as Delivered. The badge text and class update, and the toast "Order status updated to …" appears at each step |
| UI-M-08 | P2 | Cancel Order changes the status to CANCELED, the buttons disappear, and the badge has the class `status-canceled` |
| UI-M-09 | P3 | Mock a PUT failure: the toast shows "Failed to update order: …" and the status is unchanged |

### 5.7 UI: Login, protected area and logout (`tests/ui/login.spec.ts`, `protected.spec.ts`)

| ID | Pri | Case |
|---|---|---|
| UI-L-01 | P1 | The 🔒 Login link on the home page goes to `/login.html` |
| UI-L-02 | P1 | Valid login redirects to `/protected.html` and saves `auth_token` in localStorage. All 4 cards show the expected values |
| UI-L-03 | P2 | Pressing Enter in the password field submits the form |
| UI-L-04 | P2 | Invalid credentials show "Invalid username or password", keep the user on `/login.html` and save no token |
| UI-L-05 | P3 | Blank username or password shows the same error |
| UI-L-06 | P2 | The username is trimmed (`"  user "` logs in) but the password isn't (`" pass"` fails) |
| UI-L-07 | P2 | Visiting `/login.html` while logged in redirects to `/protected.html` |
| UI-L-08 | P1 | Logout clears the token and redirects to the login page. Visiting `/protected.html` again shows the logged-out state |
| UI-L-09 | P2 | With no token, `/protected.html` shows the "Log in to continue" message, no data, no Logout button, and a link to the login page |
| UI-L-10 | P2 | An **invalid** token in localStorage makes `/protected` return 401, clears the token and redirects to `/login.html` |
| UI-L-11 | P3 | Mock `/api/login` to fail: "Login failed — server unreachable" appears |
| UI-L-12 | P3 `@known-bug` | When logged out, the "Welcome! You are logged in" text should **not** be shown (D3) |

### 5.8 UI: Theme (`tests/ui/theme.spec.ts`)

| ID | Pri | Case |
|---|---|---|
| UI-T-01 | P2 | The toggle switches the `<html data-theme="dark">` attribute and the icon (🌙 ↔ ☀️), and updates `localStorage.theme` |
| UI-T-02 | P2 | The theme is kept after a reload and across pages (home, login and protected) |
| UI-T-03 | P3 | The toggle has `aria-label="Toggle dark theme"` |
| UI-T-04 | P3 `@known-bug` | The toggle should work on `/protected.html` when logged out (D4) |

### 5.8a UI: Toast (`tests/ui/notification.spec.ts`)

| ID | Pri | Case |
|---|---|---|
| UI-N-01 | P2 | The toast slides into view and hides after 3 s |
| UI-N-02 | P3 `@known-bug` | No part of the toast stays on screen after it hides (D14) |

### 5.9 Security (`tests/security/`)

| ID | Pri | Case |
|---|---|---|
| SEC-01 | P1 `@known-bug` | **XSS through the customer name.** Place an order with the name `<img src=x onerror="window.__xss=1">`. Expected: `window.__xss` is undefined and the name is shown as literal text (D1) |
| SEC-02 | P2 `@known-bug` | XSS through an item name in an order created via the API and then looked up in the UI (D1) |
| SEC-03 | P2 `@known-bug` | Forged admin token (same as API-A-06) |
| SEC-04 | P3 | The protected data isn't in the HTML of `/protected.html` itself (it must come only from the authorised API) |

### 5.10 Accessibility (`tests/a11y/axe.spec.ts`, using `@axe-core/playwright`)

| ID | Pri | Case |
|---|---|---|
| A11Y-01 | P2 | No serious or critical axe violations on `/`, `/login.html` or `/protected.html` (logged in and logged out), in both light and dark themes |
| A11Y-02 | P2 | Keyboard only: the user can add a pizza, type a name and place an order using Tab, Enter and Space |
| A11Y-03 | P3 | Form inputs have associated `<label>` elements (they do now, so this guards against regressions) |
| A11Y-04 | P3 `@known-bug` | The quantity buttons and Remove buttons have accessible names that identify the pizza (D10) |
| A11Y-05 | P3 `@known-bug` | Toasts and the login error are announced to screen readers through `role` or `aria-live` (D10) |
| A11Y-06 | P2 `@known-bug` | Focus stays on a quantity button after it's pressed (D12) |

### 5.11 Responsive and visual (optional)

| ID | Pri | Case |
|---|---|---|
| RWD-01 | P3 `@mobile` | At 375 px, there is no horizontal scrolling and the menu grid has one column. Checked: there is currently no horizontal overflow |
| RWD-02 | P3 `@mobile @known-bug` | Header controls don't cover the title or subtitle (D13) |
| VIS-01 | P3 | `toHaveScreenshot` of the home page (with the menu loaded), the login page and the protected page, in light and dark themes, in Chromium only. Mask the order IDs |

### 5.12 End-to-end journeys (`@smoke`)

| ID | Journey |
|---|---|
| E2E-01 | Customer: open the site, add 3 pizzas, place an order, see its details, then reload and look it up by ID |
| E2E-02 | Staff: receive a new order, move it through Delivering to Delivered, and check the final status through the API |
| E2E-03 | Staff: log in, view the protected data, log out, and confirm access is gone |

---

## 6. Running in CI

- **Pull requests:** run the `@smoke` tests and the `api` project. This should take under 2 minutes.
- **Pushes to `main` and nightly:** run the full suite on all browser projects, plus a11y. Run the visual tests on Chromium only.
- Tests tagged `@known-bug` use `test.fail()`, so they don't fail the build. Playwright flags any of them that starts passing.
- **App version:** the workflow checks out `alexhddev/awesome-pizza` at a pinned commit (`APP_REF`, branch `auth-section`), next to this repo, and `webServer` starts it. This is the same code as the local checkout. To test a newer app version, update `APP_REF` together with any test changes it needs.
- **Jobs:** PRs run one job: typecheck, then the `api` project, then the `@smoke` tests on Chromium. Other runs use one matrix job per project (`api`, `chromium`, `firefox`, `webkit`, `mobile`, `visual`). Each job starts its own server, so every job starts with clean data. Each job uploads its HTML report as an artifact.
- **Visual baselines:** only `-darwin` baselines are committed, so the `visual` job is skipped with a notice until `-linux` baselines exist. To create them, run the workflow manually with **update_visual_baselines** ticked, download the `visual-baselines-linux` artifact into `tests/visual/screenshots.spec.ts-snapshots/`, review the images and commit them.

---

## 7. Implementation order

1. ✅ **Done.** Update the config (`baseURL`, `webServer`, projects). Delete `tests/example.spec.ts`. Add the fixtures, API client and page objects.
2. ✅ **Done.** API tests (§5.1–5.3). They're fast and stable, and they test the business rules directly.
3. ✅ **Done.** UI tests for the critical path (P1s in §5.4–5.7) and the E2E smoke journeys.
4. ✅ **Done.** UI tests for P2 regressions, including the mocked error states.
5. ✅ **Done.** Security and `@known-bug` tests. Issue drafts for D1–D10 are in `docs/known-issues.md`, ready to file. They haven't been filed yet.
6. ✅ **Done.** Accessibility, then the optional responsive and visual tests. This step found four more bugs, D11–D14 (see `docs/known-issues.md`).
7. ✅ **Done.** CI wiring (`.github/workflows/playwright.yml`, see §6). Linux visual baselines are still to be generated.

## 8. Out of scope

- Load and performance testing (an in-memory demo server).
- A real authentication and session lifecycle: the token is hard-coded and never expires.
- Payments and delivery addresses, which the app doesn't have.
- Data persistence across server restarts, which is intentionally not supported.
