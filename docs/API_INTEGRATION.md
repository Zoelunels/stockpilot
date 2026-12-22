# API integration

- Base URL: `VITE_API_URL` at build time (public; it is in the bundle). Paths are under `/api/v1`.
- Auth: `Authorization: Bearer <session token>` from `POST /auth/login` or `/auth/register`. A 401 clears the session
  and returns to sign-in.
- Every JSON response is parsed with a zod schema (`src/lib/api/schemas.ts`). A mismatch is a `CONTRACT` error.
- Errors have one shape: `{ error: { code, message, requestId, details? } }`. Business refusals carry `details.rule`
  (shown as a link into the rule catalogue) and numbers such as `available`, `reserved` or `remainingAllowed`, which
  the message includes. Validation errors carry field paths, shown next to the fields.
- Scanner commands (receive, move, confirm pick, ship, adjust, submit count, complete replenishment) send an
  `Idempotency-Key`. The API answers a replay with `Idempotent-Replayed: true` and the first response.
- Warehouse scope: the warehouse selector lists only `warehouses` from `GET /orgs/{org}`, which the API limits to the
  caller's assignment. Another warehouse's id would answer 404.

## Contract check

`docs/openapi.json` is a byte-for-byte copy of the API's generated document. Unit tests call every function in
`src/lib/api/index.ts` and fail if any request's method and path is not in that document, or if an `Idempotency-Key`
is sent where the document does not require one or missing where it does. CI's end-to-end job checks out the API and
fails if the copies differ.

## Fixtures

`tests/fixtures/*.json` are real responses captured from the API with a seeded test database on a fixed date
(`bun run fixtures` in the API repository; token values replaced with a placeholder). A unit test parses each with its
schema and fails if a fixture has no schema mapping.
