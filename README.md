# StockPilot

[![CI](https://github.com/Zoelunels/stockpilot/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Zoelunels/stockpilot/actions/workflows/ci.yml)

The web app of **StockPilot**, a warehouse management system for small and mid-sized distributors. It knows what is
in every bin, by lot and expiry, and why, and it is built for the floor: scan, confirm, next.

![A supervisor's view of an allocated order: pick tasks by bin and lot, first expiry first](docs/screenshots/04-order-fefo-tasks.png)

- **Scan-first floor screens**: receive, put away, move, pick and count with a keyboard-wedge scanner (or by typing
  the code and pressing Enter). GS1 labels fill in the count, lot and expiry. A wrong bin, product or lot is caught at
  the scan, before anything is sent.
- **Receiving**: expected deliveries, received quantities against the over-receipt tolerance, damaged goods to
  quarantine, and a put-away suggestion after every scan.
- **Picking**: open tasks in pick-path order. Confirm fewer than asked and it is a short pick: the bin gets a count and
  the rest is allocated elsewhere if stock exists.
- **Orders**: release, allocate first-expiry-first-out with the reason any stock was passed over, pack and ship. Only
  supervisors send an order short.
- **Blind counts**: the counter never sees the expected quantity. Differences beyond tolerance go to a recount by
  someone else, then to a supervisor who did not count.
- **Stock and ledger**: by product, by bin and lot, as of any past date, and every movement with who, why and which
  document. Adjustments with reason codes, holds, min/max replenishment.
- **Setup**: warehouses, zones and bins, products and barcodes, members with roles and assigned warehouses, tolerances,
  the audit log and the rule catalogue.

The API is a separate private repository (`stockpilot-api`). This repository holds no backend code or configuration,
only a byte-for-byte copy of the API's OpenAPI document (`docs/openapi.json`), which CI compares with the real one.

> **Status:** not deployed. Local development and CI verification only. Screenshots show the synthetic demo
> organization "Nusa Gudang (synthetic data)": invented company, people, suppliers, customers and products, with
> barcodes in the GS1 restricted-circulation range.

## Stack

SvelteKit (static SPA) · Svelte 5 · Tailwind CSS 4 · zod 4 · Vitest + happy-dom · Playwright · Biome · TypeScript.

## Run it

```sh
bun install
cp .env.example .env      # VITE_API_URL, default http://localhost:8080 (the API must allow this origin)
bun run dev               # http://localhost:5173
```

Container: `docker build --build-arg VITE_API_URL=https://api.example.com -t stockpilot .` serves the built app with
nginx as a non-root user, with security headers and a hashed Content-Security-Policy.

## Checks

```sh
bun run lint && bun run typecheck && bun run test && bun run build
bun run e2e               # needs a running stockpilot-api (docs/TESTING.md)
```

## Documentation

| Document | Contents |
| --- | --- |
| [USER_WORKFLOWS](docs/USER_WORKFLOWS.md) | What each role does, page by page |
| [ARCHITECTURE](docs/ARCHITECTURE.md) | Structure, data flow, scanning, permissions in the UI, accessibility |
| [API_INTEGRATION](docs/API_INTEGRATION.md) | Client, schemas, errors, idempotency keys, the contract check, fixtures |
| [TESTING](docs/TESTING.md) | Unit, screen, contract and end-to-end tests |
| [LIMITATIONS](docs/LIMITATIONS.md) | Known gaps |

| | |
| --- | --- |
| ![Operator's pick path](docs/screenshots/03-pick-path.png) | ![Count review with differences](docs/screenshots/05-count-review.png) |
| ![Receive by scan](docs/screenshots/02-receive-by-scan.png) | ![Ledger](docs/screenshots/08-ledger.png) |

## License

MIT
