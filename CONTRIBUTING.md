# Contributing

1. `bun install`; for end-to-end tests start the API first ([docs/TESTING.md](docs/TESTING.md)).
2. Every API call goes through `src/lib/api/index.ts` with a zod schema from `src/lib/api/schemas.ts`. A response
   that does not match is shown as a contract error, never used half-parsed.
3. Every stock-changing command sends an `Idempotency-Key` from `newKey()`. Keep the key when the request failed with a
   network error, so a retry replays it; make a new one after a success or a refusal.
4. Scan handling belongs to the API (`POST …/scan`). Screens only compare the resolved result with what they expect.
5. When the API changes, copy its `docs/openapi.json` here byte for byte and recapture the fixtures with
   `bun run fixtures` in the API repository. Never edit fixtures by hand.
6. Permissions only decide what is shown; the API enforces them. Use `ctx.can(...)` and the facts the API returns,
   never role names scattered through pages.
7. Every status is shown with words and an icon, never with colour alone.
8. Before pushing: `bun run lint && bun run typecheck && bun run test && bun run build`. Never skip or weaken a test.
9. No backend code, private configuration or secrets in this repository: it is public.
