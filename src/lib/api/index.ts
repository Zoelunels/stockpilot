import { z } from "zod";
import { session } from "../session.svelte.ts";
import { createClient } from "./client.ts";
import * as S from "./schemas.ts";

export * from "./schemas.ts";

export const http = createClient({
  getToken: () => session.token,
  onUnauthenticated: () => {
    if (session.token && typeof window !== "undefined" && !window.location.pathname.startsWith("/login")) {
      session.clear();
      window.location.assign("/login?expired=1");
    }
  },
});

type Q = Record<string, string | number | boolean | undefined | null>;
/** Query string without empty values. */
export function qs(q: Q = {}): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) if (v !== undefined && v !== null && v !== "") p.set(k, String(v));
  const str = p.toString();
  return str ? `?${str}` : "";
}

/**
 * A fresh Idempotency-Key for one scanner command. A retry of the same command (a lost response, a double tap)
 * sends the same key, so the server replays the first answer instead of posting the stock again.
 */
export function newKey(): string {
  const c = globalThis.crypto;
  return c?.randomUUID ? c.randomUUID() : `k-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
const idem = (key: string) => ({ "Idempotency-Key": key });

const Empty = z.unknown();
const o = (org: string) => `/orgs/${org}`;
const w = (org: string, wh: string) => `${o(org)}/warehouses/${wh}`;

export interface MoveInput {
  fromBinId: string;
  toBinId: string;
  productId: string;
  lotId?: string | null;
  qty: number;
}
export interface PickInput {
  binId: string;
  productId: string;
  lotId?: string | null;
  qty: number;
}

/**
 * One function per API call the app makes. Every path here is checked against the backend's OpenAPI document in
 * tests/unit/contract.test.ts, so a renamed or removed endpoint fails the unit tests, not a user.
 */
export const api = {
  auth: {
    register: (body: { email: string; name: string; password: string }) =>
      http.post("/auth/register", body, S.LoginResponse),
    login: (body: { email: string; password: string }) => http.post("/auth/login", body, S.LoginResponse),
    logout: () => http.post("/auth/logout", {}, Empty),
    me: () => http.get("/auth/me", S.Me),
  },
  meta: {
    rules: () => http.get("/rules", S.Rules),
  },
  orgs: {
    list: () => http.get("/orgs", S.OrgList),
    create: (body: { name: string; timeZone?: string }) => http.post("/orgs", body, S.Created),
    get: (org: string) => http.get(o(org), S.OrgDetail),
    settings: (
      org: string,
      body: { receiveTolerancePct?: number; countToleranceUnits?: number; countTolerancePct?: number },
    ) => http.patch(`${o(org)}/settings`, body, Empty),
    audit: (org: string, q: Q = {}) => http.get(`${o(org)}/audit${qs(q)}`, S.AuditPage),
  },
  members: {
    list: (org: string) => http.get(`${o(org)}/members`, S.Members),
    add: (org: string, body: { email: string; role: S.Role; warehouseIds?: string[] }) =>
      http.post(`${o(org)}/members`, body, Empty),
    update: (org: string, userId: string, body: { role?: S.Role; warehouseIds?: string[] }) =>
      http.patch(`${o(org)}/members/${userId}`, body, Empty),
    remove: (org: string, userId: string) => http.del(`${o(org)}/members/${userId}`, Empty),
  },
  products: {
    list: (org: string, q: Q = {}) => http.get(`${o(org)}/products${qs(q)}`, S.Products),
    get: (org: string, id: string) => http.get(`${o(org)}/products/${id}`, S.Product),
    create: (
      org: string,
      body: {
        sku: string;
        name: string;
        baseUom?: string;
        lotTracked?: boolean;
        expiryTracked?: boolean;
        barcodes?: { gtin: string; uom: string; packQty: number }[];
      },
    ) => http.post(`${o(org)}/products`, body, S.Product),
    update: (org: string, id: string, body: { name?: string; active?: boolean }) =>
      http.patch(`${o(org)}/products/${id}`, body, S.Product),
    addBarcode: (org: string, id: string, body: { gtin: string; uom: string; packQty: number }) =>
      http.post(`${o(org)}/products/${id}/barcodes`, body, S.Product),
    removeBarcode: (org: string, id: string, gtin: string) =>
      http.del(`${o(org)}/products/${id}/barcodes/${gtin}`, Empty),
  },
  warehouses: {
    create: (org: string, body: { code: string; name: string; timeZone?: string }) =>
      http.post(`${o(org)}/warehouses`, body, S.Created),
    get: (org: string, wh: string) => http.get(w(org, wh), S.Warehouse),
    createZone: (org: string, wh: string, body: { code: string; name: string }) =>
      http.post(`${w(org, wh)}/zones`, body, S.Created),
    bins: (org: string, wh: string, q: Q = {}) => http.get(`${w(org, wh)}/bins${qs(q)}`, S.Bins),
    createBin: (
      org: string,
      wh: string,
      body: { zoneId: string; code: string; type: "storage" | "pick" | "quarantine"; pickSeq?: number },
    ) => http.post(`${w(org, wh)}/bins`, body, S.Created),
    scan: (org: string, wh: string, code: string) => http.post(`${w(org, wh)}/scan`, { code }, S.Scan),
  },
  inbound: {
    receipts: (org: string, wh: string, q: Q = {}) => http.get(`${w(org, wh)}/receipts${qs(q)}`, S.Receipts),
    createReceipt: (
      org: string,
      wh: string,
      body: {
        number: string;
        supplier: string;
        expectedDate?: string | null;
        lines: { productId: string; expected: number }[];
      },
    ) => http.post(`${w(org, wh)}/receipts`, body, S.Receipt),
    receipt: (org: string, id: string) => http.get(`${o(org)}/receipts/${id}`, S.Receipt),
    receive: (
      org: string,
      id: string,
      key: string,
      body: { productId: string; qty: number; lot?: string | null; expiry?: string | null; damaged?: boolean },
    ) => http.post(`${o(org)}/receipts/${id}/receive`, body, S.Received, idem(key)),
    close: (org: string, id: string) => http.post(`${o(org)}/receipts/${id}/close`, {}, S.Receipt),
    cancel: (org: string, id: string) => http.post(`${o(org)}/receipts/${id}/cancel`, {}, S.Receipt),
    putaway: (
      org: string,
      wh: string,
      q: { productId: string; lotId?: string | null; qty: number; damaged?: boolean },
    ) => http.get(`${w(org, wh)}/putaway${qs(q)}`, S.Putaway),
    move: (org: string, wh: string, key: string, body: MoveInput) =>
      http.post(`${w(org, wh)}/moves`, body, S.Moved, idem(key)),
  },
  outbound: {
    orders: (org: string, wh: string, q: Q = {}) => http.get(`${w(org, wh)}/orders${qs(q)}`, S.Orders),
    createOrder: (
      org: string,
      wh: string,
      body: {
        number: string;
        customer: string;
        shipBy?: string | null;
        minShelfLifeDays?: number | null;
        lines: { productId: string; qty: number }[];
      },
    ) => http.post(`${w(org, wh)}/orders`, body, S.Order),
    order: (org: string, id: string) => http.get(`${o(org)}/orders/${id}`, S.Order),
    release: (org: string, id: string) => http.post(`${o(org)}/orders/${id}/release`, {}, S.Order),
    allocate: (org: string, id: string) => http.post(`${o(org)}/orders/${id}/allocate`, {}, S.Allocation),
    cancel: (org: string, id: string, reason: string) =>
      http.post(`${o(org)}/orders/${id}/cancel`, { reason }, S.Order),
    pack: (org: string, id: string, packages: number) =>
      http.post(`${o(org)}/orders/${id}/pack`, { packages }, S.Order),
    ship: (org: string, id: string, key: string) => http.post(`${o(org)}/orders/${id}/ship`, {}, S.Shipped, idem(key)),
    picks: (org: string, wh: string, q: Q = {}) => http.get(`${w(org, wh)}/picks${qs(q)}`, S.Picks),
    confirmPick: (org: string, task: string, key: string, body: PickInput) =>
      http.post(`${o(org)}/picks/${task}/confirm`, body, S.PickResult, idem(key)),
  },
  control: {
    adjust: (
      org: string,
      wh: string,
      key: string,
      body: {
        binId: string;
        productId: string;
        lotId?: string | null;
        delta: number;
        reason: S.AdjustReason;
        note?: string | null;
      },
    ) => http.post(`${w(org, wh)}/adjustments`, body, S.Adjusted, idem(key)),
    holds: (org: string, wh: string) => http.get(`${w(org, wh)}/holds`, S.Holds),
    hold: (org: string, wh: string, body: { binId?: string | null; lotId?: string | null; reason: string }) =>
      http.post(`${w(org, wh)}/holds`, body, S.HoldCreated),
    releaseHold: (org: string, id: string) => http.post(`${o(org)}/holds/${id}/release`, {}, Empty),
    counts: (org: string, wh: string, q: Q = {}) => http.get(`${w(org, wh)}/counts${qs(q)}`, S.Counts),
    planCount: (org: string, wh: string, binId: string) => http.post(`${w(org, wh)}/counts`, { binId }, S.CountChanged),
    count: (org: string, id: string) => http.get(`${o(org)}/counts/${id}`, S.Count),
    startCount: (org: string, id: string) => http.post(`${o(org)}/counts/${id}/start`, {}, S.CountChanged),
    submitCount: (
      org: string,
      id: string,
      key: string,
      lines: { productId: string; lotId?: string | null; qty: number }[],
    ) => http.post(`${o(org)}/counts/${id}/submit`, { lines }, S.CountChanged, idem(key)),
    approveCount: (org: string, id: string) => http.post(`${o(org)}/counts/${id}/approve`, {}, S.CountChanged),
    cancelCount: (org: string, id: string, reason: string) =>
      http.post(`${o(org)}/counts/${id}/cancel`, { reason }, S.CountChanged),
  },
  replenishment: {
    rules: (org: string, wh: string) => http.get(`${w(org, wh)}/replenishment/rules`, S.ReplenishmentRules),
    createRule: (
      org: string,
      wh: string,
      body: { pickBinId: string; productId: string; minQty: number; maxQty: number },
    ) => http.post(`${w(org, wh)}/replenishment/rules`, body, Empty),
    deleteRule: (org: string, id: string) => http.del(`${o(org)}/replenishment/rules/${id}`, Empty),
    plan: (org: string, wh: string) => http.post(`${w(org, wh)}/replenishment/plan`, {}, S.Plan),
    tasks: (org: string, wh: string) => http.get(`${w(org, wh)}/replenishment/tasks`, S.ReplenishmentTasks),
    complete: (org: string, id: string, key: string) =>
      http.post(`${o(org)}/replenishment/tasks/${id}/complete`, {}, Empty, idem(key)),
    cancel: (org: string, id: string) => http.post(`${o(org)}/replenishment/tasks/${id}/cancel`, {}, Empty),
  },
  stock: {
    balances: (org: string, wh: string, q: Q = {}) => http.get(`${w(org, wh)}/stock${qs(q)}`, S.Balances),
    summary: (org: string, wh: string) => http.get(`${w(org, wh)}/stock/summary`, S.Summary),
    asOf: (org: string, wh: string, date: string, productId?: string) =>
      http.get(`${w(org, wh)}/stock/as-of${qs({ date, productId })}`, S.AsOf),
    ledger: (org: string, wh: string, q: Q = {}) => http.get(`${w(org, wh)}/ledger${qs(q)}`, S.Ledger),
  },
};
