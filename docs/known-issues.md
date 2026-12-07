# Known issues in Awesome Pizza

These are **drafts, not yet filed.** Each one is ready to paste into the app's issue tracker. When an issue is filed, add its link to the heading here, and also to the matching test's `annotation` and the `test.fail()` reason.

Every issue has a test tagged `@known-bug` that is marked `test.fail()`. These tests are **expected to fail** while the bug exists. When the bug is fixed, Playwright reports the test as an unexpected pass. Then remove the `test.fail()` line and the `@known-bug` tag, so the test stays as a regression check.

To run them all: `npm run test:known-bugs`.

App version checked: `awesome-pizza` at its current local checkout, December 2026.

| # | Severity | Title | Tests |
|---|---|---|---|
| [D1](#d1) | High (security) | Stored XSS in order details | SEC-01 (×2), SEC-02 |
| [D2](#d2) | High (security) | `/api/admin` accepts forged tokens | API-A-06, SEC-03 |
| [D3](#d3) | Medium | Protected page says "You are logged in" when logged out | UI-L-12 |
| [D4](#d4) | Low | Theme toggle doesn't work on the protected page when logged out | UI-T-04 |
| [D5](#d5) | Medium | Server allows any order status change | API-O-14 |
| [D6](#d6) | Medium | Order items aren't validated against the menu or a sensible quantity | API-O-15 (×3) |
| [D7](#d7) | Low (docs) | README documents `name` but the API needs `sender` | API-O-06 (README case) |
| [D8](#d8) | Low | API errors are returned as HTML instead of JSON | API-O-16 (×2) |
| [D9](#d9) | Low | No way to delete orders or reset test data | none (affects test design) |
| [D10](#d10) | Info (a11y) | Errors and cart updates aren't announced to screen readers | A11Y-04, A11Y-05 |
| [D11](#d11) | Medium (a11y) | Colour contrast fails WCAG AA | A11Y-01 contrast (light, dark) |
| [D12](#d12) | Medium (a11y) | Keyboard focus is lost after pressing + or − | A11Y-06 |
| [D13](#d13) | Low | Header buttons overlap the title on phones | RWD-02 (×3) |
| [D14](#d14) | Low | A strip of the toast stays on screen after it hides | UI-N-02 |

---

## D1

**Stored XSS: customer and item names are rendered as HTML in order details**

**Severity:** High (security)

**Steps to reproduce**
1. Open `http://localhost:3000/`.
2. Add any pizza, enter the name `<img src=x onerror="alert(document.domain)">` and click **Place Order**.
3. The alert runs. It runs again for anyone who later looks up that order ID under **Order Management**.

The same happens with an item name sent through `POST /api/orders`, for example `{"name": "<img src=x onerror=alert(1)>", "quantity": 1}`.

**Expected:** names are shown as plain text.
**Actual:** names are inserted with `innerHTML`, so any HTML in them is rendered and its scripts run.

**Where:** `ui/script.js` builds the menu, cart and order details from template strings assigned to `innerHTML` (lines 90, 133 and 252). `ui/protected.js:41` does the same with API data.

**Suggested fix:** build these elements with `textContent` and `createElement`, or escape every interpolated value. Remove the inline `onclick="...('${item.name}')"` handlers, which have the same problem, and use `addEventListener` instead. Validating names on the server (see D6) is a second layer of defence, but the escaping is the real fix.

**Tests:** `tests/security/xss.spec.ts` covers SEC-01 (a name typed in the UI and a name stored through the API) and SEC-02 (an item name).

---

## D2

**`/api/admin` accepts forged tokens**

**Severity:** High (security)

**Steps to reproduce**
```bash
TOKEN=$(printf '{"role":"admin","x":1}' | base64)
curl -H "Authorization: Bearer $TOKEN" http://localhost:3000/api/admin
# {"success":true,"message":"Welcome, admin!"}
```

**Expected:** 401 or 403. Only a token issued by the server should be accepted.
**Actual:** 200. The endpoint base64-decodes whatever it receives and trusts `role: "admin"`. The token has no signature, so anyone can create one.

**Where:** `api/server.ts`, the `GET /api/admin` handler.

**Suggested fix:** issue signed tokens, such as a JWT with a server secret, and check the signature before reading any claims. At a minimum, use the same `requireToken` check as `/api/protected`.

**Tests:** API-A-06 in `tests/api/auth.spec.ts` and SEC-03 in `tests/security/auth-bypass.spec.ts`.

---

## D3

**The protected page says "You are logged in" to logged-out visitors**

**Severity:** Medium

**Steps to reproduce**
1. Clear site data, or log out.
2. Open `http://localhost:3000/protected.html`.

**Expected:** only the "This page is only visible to logged-in users. Log in to continue." message.
**Actual:** the page also shows "🔑 Protected Area" and "Welcome! You are logged in. Here is the secret staff data." above that message.

**Where:** `ui/protected.js:9` shows the whole `#main-content` section when there's no token.

**Suggested fix:** when there's no token, show only `#auth-required-msg`, or move the heading and welcome text into a container that is shown only when logged in.

**Test:** UI-L-12 in `tests/ui/protected.spec.ts`.

---

## D4

**The theme toggle does nothing on the protected page when logged out**

**Severity:** Low

**Steps to reproduce:** log out, open `/protected.html` and click 🌙.

**Expected:** the theme switches, as it does on the other pages.
**Actual:** nothing happens.

**Where:** `ui/protected.js` returns early when there's no token (line 10), before the click listener is attached (line 17).

**Suggested fix:** attach the theme toggle listener before the token check.

**Test:** UI-T-04 in `tests/ui/theme.spec.ts`.

---

## D5

**The server allows any order status change**

**Severity:** Medium

**Steps to reproduce**
```bash
curl -X PUT -H 'Content-Type: application/json' -d '{"status":"RECEIVED"}' \
  http://localhost:3000/api/orders/order-003   # order-003 is DELIVERED
# 200, status is now RECEIVED
```

**Expected:** only these changes are allowed: RECEIVED → DELIVERING, RECEIVED → CANCELED, and DELIVERING → DELIVERED. Anything else returns 400.
**Actual:** any valid status can be set from any other status. Only the UI limits which buttons it shows.

**Where:** `api/server.ts`, the `PUT /api/orders/:id` handler.

**Suggested fix:** check the change against a table of allowed transitions. Decide whether DELIVERING → CANCELED should be allowed.

**Test:** API-O-14 in `tests/api/orders.spec.ts`.

---

## D6

**Order items aren't checked against the menu or a sensible quantity**

**Severity:** Medium

**Steps to reproduce:** `POST /api/orders` with `{"sender":"T","contents":[{"name":"Sushi","quantity":1.5}]}` returns 201. `quantity: 1000000` is also accepted.

**Expected:** 400 for items that aren't on the daily menu, quantities that aren't whole numbers, and quantities above a limit, such as 20 per item.
**Actual:** all of these are accepted and stored.

**Where:** `api/server.ts`, the item validation in `POST` and `PUT /api/orders`.

**Suggested fix:** check that `item.name` is one of the names in `dailyMenu`. Require `Number.isInteger(quantity)`, with `1 <= quantity <= MAX`.

**Tests:** the three API-O-15 tests in `tests/api/orders.spec.ts`: an item not on the menu, a fractional quantity, and a very large quantity.

---

## D7

**README documents `name` for orders, but the API needs `sender`**

**Severity:** Low (documentation)

**Steps to reproduce:** follow the README's `curl -X POST ... -d '{"name": "Test Customer", ...}'` example. It returns 400 "Order sender is required…". The README's response examples and data model also show `name` instead of `sender`.

**Expected:** the README matches the API, which uses `sender` in `model/Model.ts`.

**Suggested fix:** update the README: the request bodies, the response examples, the `order` type and the curl examples.

**Test:** API-O-06, "rejects README-style `name` instead of `sender`". It checks the current API behaviour, so it passes. It isn't a `@known-bug` test, because the fix belongs in the docs.

---

## D8

**API errors are returned as HTML instead of the documented JSON format**

**Severity:** Low

**Steps to reproduce**
- `GET /api/does-not-exist` returns 404 with Express's HTML page "Cannot GET …".
- `POST /api/orders` with the body `{"sender": "x",` (malformed JSON) returns 400 with an HTML stack-trace page.

**Expected:** the same JSON shape as every other error: `{ "success": false, "error": "...", "message": "..." }`.

**Suggested fix:** add a catch-all `app.use('/api', ...)` 404 handler and an error-handling middleware `(err, req, res, next)` that returns JSON. The error handler also stops stack traces from being sent to clients.

**Tests:** the two API-O-16 tests in `tests/api/orders.spec.ts`.

---

## D9

**No way to delete orders or reset data**

**Severity:** Low (testability)

**Problem:** orders can be created and updated but never deleted, and there's no reset. Automated tests therefore leave orders on the server for as long as it runs. The test suite works around this by creating a new order for each test and never changing the sample orders (`TEST_PLAN.md` §4), but data builds up over long runs.

**Suggestion:** either add `DELETE /api/orders/:id`, or add a test-only `POST /api/test/reset` that is enabled only when `NODE_ENV=test`.

**Tests:** none. This affects how the tests are designed.

---

## D10

**Errors and cart updates aren't announced to screen readers**

**Severity:** Info (accessibility)

**Problem:**
- The login error (`#login-error`) and the toast (`#notification`) appear without `role="alert"` or `aria-live`, so screen reader users aren't told about them.
- Cart changes aren't announced either.
- The quantity buttons are labelled only "−" and "+", and the Remove buttons only "Remove", so it isn't clear which pizza each one affects.

**Suggested fix:**
- Add `role="alert"` to `#login-error`, and `role="status" aria-live="polite"` to `#notification` and the cart total.
- Give the buttons names such as `aria-label="Add one Margherita Pizza"` and `aria-label="Remove Margherita Pizza from cart"`.

**Tests:** A11Y-04 (button names) and A11Y-05 (live regions) in `tests/a11y/axe.spec.ts`.

---

## D11

**Colour contrast fails WCAG AA in both themes**

**Severity:** Medium (accessibility)

**Found by:** an axe scan (rule `color-contrast`, impact *serious*) of every page in both themes.

**Failing elements**
- **Light theme:** the orange section headings (`#ff6b35` on white: "Today's Menu", "Your Order", "Order Management", "Cart", "Order Items", "Protected Area"), the staff-card labels, the Login and Place Order buttons (white on orange), the blue RECEIVED and green DELIVERED status badges, and the toast.
- **Dark theme:** the Login and Place Order buttons, the status badges, the grey "Mark as Delivered" button, the toast, and the "Log in" link on the logged-out staff page.
- The **disabled** Place Order button (white on `#ccc`) is also flagged.

**Expected:** text has a contrast ratio of at least 4.5:1, or 3:1 for large text (WCAG 2.1 SC 1.4.3).

**Suggested fix:** use a darker orange for text on light backgrounds, such as `#c2410c`, which is about 5:1 on white. Use dark text on orange buttons, or a darker button colour. Darken the badge colours.

Separately, axe reports a *moderate* `heading-order` issue: the order details use an `<h4>` directly after an `<h2>`.

**Tests:** "A11Y-01 colour contrast" in `tests/a11y/axe.spec.ts`, one test per theme. The other A11Y-01 tests skip the contrast rule, so they still catch any new serious problem.

---

## D12

**Keyboard focus is lost after pressing + or −**

**Severity:** Medium (accessibility)

**Steps to reproduce:** use Tab to reach a pizza's **+** button and press Enter.

**Expected:** focus stays on the button, so the user can press it again or Tab on to the next control.
**Actual:** `updateQuantity()` re-renders the whole menu with `renderMenu()`, which destroys the focused button. Focus falls back to the page, and the next Tab starts again from the top of the menu. This happens in all three browser engines. Adding three pizzas takes dozens of Tab presses.

**Where:** `ui/script.js`, `updateQuantity()` and `removeFromCart()` both call `renderMenu()`.

**Suggested fix:** update only the quantity `<span>` instead of re-rendering the menu, or restore focus to the same button after rendering.

**Test:** A11Y-06 in `tests/a11y/axe.spec.ts`. A11Y-02 shows that a keyboard user can still finish an order, but it doesn't count Tab presses.

---

## D13

**Header buttons overlap the title on phones**

**Severity:** Low

**Steps to reproduce:** open any page at a width of 375 px.

**Actual**
- **Home page:** the 🌙 toggle covers the end of "Awesome Pizza", and the 🔒 Login link covers the end of the subtitle.
- **Login page:** the toggle covers the title.
- **Staff page:** the Logout button covers the start of the title and the toggle covers its end.

**Where:** `.theme-toggle`, `.header-controls` and `.logout-btn` use `position: absolute`, and the `@media (max-width: 768px)` rules don't make room for them.

**Suggested fix:** on narrow screens, put the controls in their own row (for example `position: static` with a flex row above the title), or add horizontal padding to `header h1` and `header p` equal to the controls' width.

**Tests:** RWD-02 in `tests/ui/responsive.spec.ts`, with one test each for the home, login and staff pages. They run in the `mobile` project.

---

## D14

**A strip of the toast stays on screen after it hides**

**Severity:** Low

**Steps to reproduce:** trigger any toast, such as "Order found", and wait 3 seconds.

**Expected:** the toast slides fully out of view.
**Actual:** a 20px strip, green or red, stays at the right edge of the window until the next toast. This happens in all three browser engines.

**Where:** `.notification` is `position: fixed; right: 20px` and is hidden with `transform: translateX(100%)`. That moves it by its own width, but the 20px offset from the edge stays on screen.

**Suggested fix:** hide it with `transform: translateX(calc(100% + 20px))`, or add `visibility: hidden` / `opacity: 0` when it isn't shown. Either option also stops screen readers from finding a stale message.

**Test:** UI-N-02 in `tests/ui/notification.spec.ts`. UI-N-01 checks that the toast appears and hides on time.
