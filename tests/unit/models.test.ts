import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { z } from "zod";
import * as S from "../../src/lib/api/schemas.ts";

/**
 * Every fixture is a real response captured from the StockPilot API (be/scripts/capture-fixtures.ts). Parsing them
 * with the app's schemas proves the screens read exactly what the API sends, field for field.
 */
const fixture = (name: string): unknown =>
  JSON.parse(readFileSync(join(process.cwd(), "tests", "fixtures", `${name}.json`), "utf8"));

const CASES: [string, z.ZodType][] = [
  ["login", S.LoginResponse],
  ["me", S.Me],
  ["orgs", S.OrgList],
  ["org-owner", S.OrgDetail],
  ["org-supervisor", S.OrgDetail],
  ["org-operator", S.OrgDetail],
  ["org-viewer", S.OrgDetail],
  ["members", S.Members],
  ["warehouse", S.Warehouse],
  ["bins", S.Bins],
  ["products", S.Products],
  ["product", S.Product],
  ["scan-gs1", S.Scan],
  ["scan-bin", S.Scan],
  ["receipts", S.Receipts],
  ["receipt", S.Receipt],
  ["receive", S.Received],
  ["putaway", S.Putaway],
  ["move", S.Moved],
  ["orders", S.Orders],
  ["release", S.Order],
  ["allocate", S.Allocation],
  ["order-allocated", S.Order],
  ["order-shipped", S.Order],
  ["picks", S.Picks],
  ["pick-confirm", S.PickResult],
  ["pick-wrong", S.ApiErrorBody],
  ["forbidden", S.ApiErrorBody],
  ["adjust", S.Adjusted],
  ["holds", S.Holds],
  ["counts", S.Counts],
  ["count-operator", S.Count],
  ["count-review", S.Count],
  ["replenishment-rules", S.ReplenishmentRules],
  ["replenishment-tasks", S.ReplenishmentTasks],
  ["stock", S.Balances],
  ["stock-summary", S.Summary],
  ["stock-asof", S.AsOf],
  ["ledger", S.Ledger],
  ["audit", S.AuditPage],
  ["rules", S.Rules],
];

describe("captured API responses parse with the app's schemas", () => {
  it("every captured fixture has a schema here", () => {
    const files = readdirSync(join(process.cwd(), "tests", "fixtures")).map((f) => f.replace(/\.json$/, ""));
    expect(files.filter((f) => !CASES.some(([name]) => name === f))).toEqual([]);
  });
  for (const [name, schema] of CASES) {
    it(name, () => {
      const r = schema.safeParse(fixture(name));
      if (!r.success) throw new Error(`${name}: ${JSON.stringify(r.error.issues.slice(0, 5), null, 1)}`);
      expect(r.success).toBe(true);
    });
  }
});
