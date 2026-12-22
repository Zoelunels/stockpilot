# Testing

| Layer | Files | What it proves |
| --- | --- | --- |
| Contract | `tests/unit/contract.test.ts` | Every function in the API client sends a method and path that exist in the API's OpenAPI document; the `Idempotency-Key` is sent on exactly the 7 commands that require it; the endpoints the product relies on exist |
| Models | `tests/unit/models.test.ts` | All 41 captured API responses parse with their schemas, and no fixture is left without one |
| Helpers | `tests/unit/helpers.test.ts` | Calendar dates and day arithmetic across month and leap-year ends; "expires today" is unusable; quantities and signed changes; permissions; remembered organization or warehouse dropped when gone; safe redirects; query strings; unique keys; error messages with the API's numbers and rule |
| Screens | `tests/unit/screens.test.ts` | Rendered against captured responses with fetch stubbed: receive by GS1 scan with lot and expiry filled in, the same key resent after a lost response, a product not on the receipt refused before posting, no scan field for a viewer; the pick path, wrong bin and wrong lot caught at the scan, full and short picks; a blind count never showing the expectation, approval only by a supervisor who did not count, scanned lines summed by lot and an unknown lot refused; allocation shortfall reasons; the member list for owners only |
| End to end | `tests/e2e/journey.spec.ts` | Real browser, real API, real PostgreSQL. An owner builds a warehouse, a product and a team of four. A supervisor expects 100. An operator receives two lots by GS1 scan and scans the bin to put them away; an expired label is refused. Allocation of 50 takes the earlier-expiring lot first. The operator picks one task short, which plans a count; a wrong bin is caught. The operator cannot ship short; the supervisor packs and ships. The count is frozen against moves, needs a recount by another operator and is approved by the supervisor. Ledger and stock agree; the viewer can only look; the audit log shows the decisions |
| Screenshots | `tests/e2e/screenshots.spec.ts` | Reads the synthetic demo organization as operator, supervisor and owner and writes 15 images to `docs/screenshots` |

Any request a screen test did not mock fails the test.

Last local runs:
- `bun run test`: 65 pass, 0 fail (4 files).
- `bun run e2e` with Edge against the API and PostgreSQL 17: the journey passed in 29.4 s; the screenshot spec passed
  and wrote 15 screenshots.

## End to end locally

```sh
# In stockpilot-api: PostgreSQL + API (+ demo seed for screenshots)
docker compose up -d --build --wait && docker compose run --rm seed
# Here
bun run e2e                                           # PW_CHANNEL=msedge to use an installed Edge
E2E_SCREENSHOTS=docs/screenshots E2E_DEMO_PASSWORD=… bun run e2e tests/e2e/screenshots.spec.ts
```
