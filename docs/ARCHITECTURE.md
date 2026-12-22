# Architecture

A client-rendered SvelteKit app (`adapter-static`, fallback `200.html`) served by nginx. Every page talks to the API
from the browser; there is no server-side code.

```
src/lib/api/        client.ts (fetch, errors), schemas.ts (zod), index.ts (one function per endpoint, newKey())
src/lib/            session (token in sessionStorage), context (organization, warehouse, permissions, "today"),
                    resource (latest-request-wins loading state), format, labels, permissions, nav
src/lib/components/ ScanInput, StatusChip, Kpi, Modal, ConfirmDialog, ErrorBanner, RequireOrg, …
src/routes/         home, receive, receive/[id], pick, move, counts, counts/[id], replenishment, orders, orders/[id],
                    stock, ledger, holds, products, products/[id], warehouse, members, audit, rules, orgs, login,
                    register
```

## Data flow

- `ctx` loads the caller's organizations and the current one (`GET /orgs/{org}`). That response carries the role, the
  permission list, the warehouses the caller may work in, the tolerances and the organization's **today**. The
  selected organization and warehouse are remembered by id in `localStorage` (no other data), and dropped if they no
  longer exist.
- Pages load through `Resource`, so only the latest request updates the page (no stale data after switching
  warehouse quickly).
- After a change, the page reloads what it shows from the API instead of patching local state, so balances, statuses
  and reservations always come from the server.

## Scanning

`ScanInput` is a plain text field that keeps focus: a keyboard-wedge scanner types the code and presses Enter, and a
person can do the same by hand. Every scan goes to `POST …/scan`, which resolves it to a bin or to a product with
quantity, lot and expiry; the GS1 parsing lives in the API, not here. Each screen then checks the scan against what it
expects (the receipt's products, the task's bin, product and lot, the count's bin) and says what is wrong before
anything is posted. The API checks the same things again.

Every stock-changing command carries an `Idempotency-Key` from `newKey()`. A screen keeps the key when the request
failed with a network error, so pressing the button again replays the first request instead of posting twice, and
makes a new key after a success or a refusal.

## Permissions in the UI

Navigation and controls follow `ctx.can(permission)` from the API's permission list, and per-record facts from the API
(`countedByMe`, whether an order is short). This is convenience only: the API checks every request. Pages reached by
address without permission show a "your role cannot …" note and make no request. Counters are never shown an expected
quantity because the API does not send one to them.

## Dates

Calendar dates (expiry, ship-by, as-of) are `YYYY-MM-DD` strings with UTC arithmetic, so no time zone shifts them.
Times (ledger, audit) are shown in the warehouse's time zone. "Expires today" is shown as unusable, as allocation
treats it.

## Accessibility

Labels on every input, native `<dialog>` for modals (focus trapped, Escape closes), statuses shown with words and an
icon as well as colour, `role="alert"` for errors and `role="status"` for scan results, visible focus rings, and a
large monospace bin code on the pick screen.

## Security

The session token is kept in `sessionStorage` (per tab, gone when the tab closes) and revoked on the server at sign-out.
Redirects after sign-in accept same-origin paths only. nginx sends a hashed Content-Security-Policy (via SvelteKit),
`X-Frame-Options: DENY`, `nosniff`, a strict referrer policy and `Cache-Control: no-store` for the app shell.
