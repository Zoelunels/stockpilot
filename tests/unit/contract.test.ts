import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

vi.mock("$app/navigation", () => ({ goto: vi.fn() }));

/** The backend's OpenAPI document, copied byte for byte into docs/openapi.json (CI fails if the copies differ). */
const spec = JSON.parse(readFileSync("docs/openapi.json", "utf8")) as {
  paths: Record<string, Record<string, { parameters?: { in: string; name: string; required?: boolean }[] }>>;
};
const documented = Object.entries(spec.paths).flatMap(([path, ops]) =>
  Object.entries(ops).map(([method, op]) => ({
    method: method.toUpperCase(),
    path,
    re: new RegExp(`^${path.replace(/\{[A-Za-z]+\}/g, "[^/]+")}$`),
    idempotent: (op.parameters ?? []).some((p) => p.in === "header" && p.name === "Idempotency-Key" && p.required),
  })),
);

interface Seen {
  method: string;
  path: string;
  idempotencyKey: string | null;
}
async function callEverything(): Promise<{ seen: Seen[]; functions: number }> {
  const seen: Seen[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const headers = (init.headers ?? {}) as Record<string, string>;
    seen.push({
      method: init.method!,
      path: new URL(url).pathname.replace("/api/v1", ""),
      idempotencyKey: headers["Idempotency-Key"] ?? null,
    });
    return new Response("{}", { status: 418 });
  });
  const { api } = await import("../../src/lib/api/index.ts");
  let functions = 0;
  for (const group of Object.values(api)) {
    for (const fn of Object.values(group) as ((...a: unknown[]) => Promise<unknown>)[]) {
      functions++;
      // Every function takes ids and keys as leading string arguments, then a body or query object.
      await fn("x", "x", "x", "x", "x").catch(() => undefined);
    }
  }
  vi.unstubAllGlobals();
  return { seen, functions };
}

describe("API contract", () => {
  it("every request the app makes exists in the backend's OpenAPI document", async () => {
    const { seen, functions } = await callEverything();
    expect(seen).toHaveLength(functions);
    const unknown = seen.filter((s) => !documented.some((d) => d.method === s.method && d.re.test(s.path)));
    expect(unknown).toEqual([]);
  }, 30_000);

  it("sends an Idempotency-Key on exactly the commands the API requires it for", async () => {
    const { seen } = await callEverything();
    for (const s of seen) {
      const op = documented.find((d) => d.method === s.method && d.re.test(s.path))!;
      expect({ path: op.path, key: s.idempotencyKey !== null }).toEqual({ path: op.path, key: op.idempotent });
    }
    // The scanner commands: receive, move, pick, ship, adjust, count submit, replenishment complete.
    expect(documented.filter((d) => d.idempotent)).toHaveLength(7);
  }, 30_000);

  it("covers the endpoints the product relies on", () => {
    const paths = Object.keys(spec.paths);
    for (const p of [
      "/orgs/{org}/warehouses/{wh}/scan",
      "/orgs/{org}/receipts/{receipt}/receive",
      "/orgs/{org}/warehouses/{wh}/putaway",
      "/orgs/{org}/warehouses/{wh}/moves",
      "/orgs/{org}/orders/{order}/allocate",
      "/orgs/{org}/picks/{task}/confirm",
      "/orgs/{org}/orders/{order}/ship",
      "/orgs/{org}/counts/{count}/submit",
      "/orgs/{org}/counts/{count}/approve",
      "/orgs/{org}/warehouses/{wh}/stock/as-of",
      "/orgs/{org}/warehouses/{wh}/ledger",
      "/rules",
    ]) {
      expect(paths).toContain(p);
    }
  });
});
